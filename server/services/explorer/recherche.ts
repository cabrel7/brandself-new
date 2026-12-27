// Explorer : recherche « de quoi avez-vous besoin ? ». Trois temps : le lieu écrit dans la saisie devient un filtre (lieu-saisi.ts), le reste trouve des métiers
// et du texte classés par pertinence (pertinence.ts), et un lieu sans personne propose le même métier ailleurs. Aucune concaténation SQL : toute valeur
// est un paramètre ; `%`, `_` et `\` saisis sont lus littéralement. La rotation du jour ne départage que les égalités ; jamais de classement payant.
import { and, or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import {
  EXPLORER_AILLEURS_MAX,
  EXPLORER_LIEU_PARTOUT,
  EXPLORER_RECHERCHE_CATEGORIES_MAX,
  EXPLORER_RECHERCHE_MIN,
  normaliserTerme,
  pagesExplorer,
} from '../../../shared/explorer'
import type { RechercheExplorerQuery } from '../../../shared/schemas/explorer'
import type { ElementFilDTO, RechercheDTO } from '../../../shared/dto/explorer'
import { vitrines } from '../../../shared/db/schema'
import { UnprocessableError } from '../../exceptions/http'
import { compteurDe, lireCompteurs } from './compteurs'
import { chargerCartesResultat } from './fiches'
import { sqlDansPays, sqlFiltreLieu } from './filtres'
import { lireLieuSaisi } from './lieu-saisi'
import { listerLignes } from './listes'
import { evaluerPertinence, motsUtiles, sqlDansTexte } from './pertinence'

// Coût : une saisie de 2 caractères (minimum voulu par la spec) lance un ILIKE '%xx%' sur `explorer_texte` ; l'index GIN trigramme n'aide pas en dessous de
// 3 caractères. Le rang et les titres de services sont calculés sur les seules vitrines visibles (parcours borné par le limiteur de 60 requêtes par
// minute et par adresse). Accepté en v1 ; à revoir au-delà de quelques milliers de vitrines visibles.

function sqlDansCategorie(slug: string | undefined): SQL | undefined {
  return slug === undefined
    ? undefined
    : sql`${vitrines.explorerMetierId} IN (
      WITH RECURSIVE sous AS (
        SELECT id FROM explorer_categories WHERE slug = ${slug} AND actif
        UNION ALL
        SELECT c.id FROM explorer_categories c JOIN sous ON c.parent_id = sous.id
      ) SELECT id FROM sous)`
}

/** Le même pays d'abord. */
function sqlAutrePays(code: string): SQL {
  return sql`(NOT ${sqlDansPays(code)})::int`
}

/** Résultats de la recherche : cartes de vitrines visibles + catégories proposées (celles qui ont au moins une vitrine). */
export async function rechercher(requete: RechercheExplorerQuery, now: Date): Promise<RechercheDTO> {
  const saisie = normaliserTerme(requete.q)
  if (saisie.length < EXPLORER_RECHERCHE_MIN) throw new UnprocessableError('RECHERCHE_INVALIDE')

  const compteurs = await lireCompteurs(now)
  const lieuSaisi = await lireLieuSaisi(requete.q, compteurs)
  const lieuEnvoye = requete.pays !== undefined || requete.ville !== undefined
  // Un lieu envoyé, ou « partout », l'emporte sur le lieu écrit ; celui-ci sort quand même du texte cherché (« plombier Abidjan » cherche un plombier).
  const lieuDetecte = lieuEnvoye || requete.lieu === EXPLORER_LIEU_PARTOUT ? null : lieuSaisi
  const reste = lieuSaisi === null ? saisie : normaliserTerme(lieuSaisi.reste)
  const resteUtile = reste.length >= EXPLORER_RECHERCHE_MIN
  // Seulement un lieu : toutes ses vitrines. S'il ne sert pas de filtre, c'est peut-être un nom de personne (« Victoria ») : la saisie entière.
  const terme = resteUtile ? reste : lieuDetecte === null ? saisie : null

  const pertinence = terme === null ? null : await evaluerPertinence(terme)
  const filtreLieu = lieuDetecte === null
    ? sqlFiltreLieu(requete)
    : sqlFiltreLieu({ pays: lieuDetecte.pays.toLowerCase(), ville: lieuDetecte.filtres.ville?.slug })
  const filtreCategorie = sqlDansCategorie(requete.categorie)
  const mots = terme === null ? [] : motsUtiles(terme)

  const { lignes, total } = await listerLignes(and(pertinence?.condition, filtreCategorie, filtreLieu), requete.page, now, { dabord: pertinence === null ? [] : [pertinence.rang] })
  const sansResultatLocal = filtreLieu !== undefined && total === 0
  const paysDemande = lieuDetecte?.pays ?? requete.pays

  const chercherAilleurs = async () => {
    if (!sansResultatLocal) return []
    const memePays = paysDemande === undefined ? undefined : sqlDansPays(paysDemande)
    const parNom = sqlDansTexte(saisie)
    // Un lieu seul, sans personne : qui porte ce nom, sinon le reste du pays.
    const condition = pertinence?.condition ?? or(sql`(${parNom})`, memePays)
    const rang = pertinence?.rang ?? sql`(NOT (${parNom}))::int`
    const { lignes: autres } = await listerLignes(and(condition, filtreCategorie), 1, now, {
      dabord: [rang, ...(paysDemande === undefined ? [] : [sqlAutrePays(paysDemande)])],
      parPage: EXPLORER_AILLEURS_MAX,
    })
    return chargerCartesResultat(autres, mots)
  }
  const [resultats, ailleurs] = await Promise.all([chargerCartesResultat(lignes, mots), chercherAilleurs()])

  const categories: ElementFilDTO[] = (pertinence?.categories ?? [])
    .filter((c) => compteurDe(compteurs.categories, c.id).nombre > 0)
    .slice(0, EXPLORER_RECHERCHE_CATEGORIES_MAX)
    .map((c) => ({ slug: c.slug, libelle: c.libelle }))
  // Un seul caractère à côté du lieu n'est pas cherché : le terme est alors vide, comme pour un lieu seul.
  const termeCherche = lieuDetecte === null ? requete.q : resteUtile ? lieuDetecte.reste : ''
  return { terme: termeCherche, resultats, total, page: requete.page, pages: pagesExplorer(total), categories, filtresDetectes: lieuDetecte?.filtres ?? {}, sansResultatLocal, ailleurs }
}
