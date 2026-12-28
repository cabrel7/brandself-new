// Explorer : recherche « de quoi avez-vous besoin ? ». Trois temps : le lieu écrit dans la saisie devient un filtre (lieu-saisi.ts), le reste trouve des métiers
// et du texte classés par pertinence (pertinence.ts), et un lieu sans personne propose le même métier ailleurs ; si vraiment personne ne répond, des vitrines
// proches ou un terme ressemblant, annoncés comme tels (suggestion.ts). Aucune concaténation SQL : toute valeur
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
import { developperTerme, racineTerme } from '../../../shared/explorer-termes'
import type { RechercheExplorerQuery } from '../../../shared/schemas/explorer'
import type { ElementFilDTO, RechercheDTO } from '../../../shared/dto/explorer'
import { vitrines } from '../../../shared/db/schema'
import { UnprocessableError } from '../../exceptions/http'
import { compteurDe, lireCompteurs } from './compteurs'
import { chargerCartesResultat } from './fiches'
import { sqlDansPays, sqlFiltreLieu } from './filtres'
import type { LigneFicheExplorer } from './fiches'
import { lireLieuSaisi } from './lieu-saisi'
import { compterLignes, listerLignes } from './listes'
import type { LignesPage } from './listes'
import { evaluerPertinence, motsUtiles, sqlDansTexte, sqlPorteLeNom, sqlRang } from './pertinence'
import { evaluerProches, suggererTerme } from './suggestion'

// Coût : une saisie de 2 caractères (minimum voulu par la spec) lance un ILIKE '%xx%' sur `explorer_texte` ; l'index GIN trigramme n'aide pas en dessous de
// 3 caractères. Le rang et les titres de services sont calculés sur les seules vitrines visibles. Deux limites par adresse bornent ce parcours : celle de l'API
// (limite.ts, `limiterExplorer`) et celle des pages HTML, dont l'appel interne échappe à la première (`limiterPagesExplorer`). Accepté en v1 ; à revoir au-delà de quelques milliers de vitrines visibles.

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

const PERSONNE: LignesPage = { lignes: [], total: 0 }

/** Résultats de la recherche : cartes de vitrines visibles + catégories proposées (celles qui ont au moins une vitrine). */
export async function rechercher(requete: RechercheExplorerQuery, now: Date): Promise<RechercheDTO> {
  const saisie = normaliserTerme(requete.q)
  if (saisie.length < EXPLORER_RECHERCHE_MIN) throw new UnprocessableError('RECHERCHE_INVALIDE')

  const compteurs = await lireCompteurs(now)
  const lieuSaisi = await lireLieuSaisi(requete.q, compteurs)
  const lieuEnvoye = requete.pays !== undefined || requete.ville !== undefined
  // Un lieu envoyé, ou « partout », l'emporte sur le lieu écrit : la saisie est alors cherchée entière d'abord (« Victoria Ngo » est une personne), puis sans le
  // lieu (« plombier Abidjan » cherche aussi un plombier).
  const lieuDetecte = lieuEnvoye || requete.lieu === EXPLORER_LIEU_PARTOUT ? null : lieuSaisi
  const reste = lieuSaisi === null ? saisie : normaliserTerme(lieuSaisi.reste)
  const resteUtile = reste.length >= EXPLORER_RECHERCHE_MIN
  // Seulement un lieu : toutes ses vitrines. S'il ne sert pas de filtre, c'est peut-être un nom de personne (« Victoria ») : la saisie entière.
  const terme = resteUtile ? reste : lieuDetecte === null ? saisie : null

  const pertinence = terme === null ? null : await evaluerPertinence({ terme, saisie, saisieAussi: lieuDetecte === null && terme !== saisie })
  const filtreLieu = lieuDetecte === null
    ? sqlFiltreLieu(requete)
    : sqlFiltreLieu({ pays: lieuDetecte.pays.toLowerCase(), ville: lieuDetecte.filtres.ville?.slug })
  const filtreCategorie = sqlDansCategorie(requete.categorie)
  const porteLeNom = sqlPorteLeNom(saisie)
  const paysDemande = lieuDetecte?.pays ?? requete.pays
  const memePaysDabord = paysDemande === undefined ? [] : [sqlAutrePays(paysDemande)]

  const chercherIci = async (): Promise<LignesPage> => {
    // Le lieu n'est que DEVINÉ dans la saisie : la personne qui porte tout ce nom reste trouvée, où qu'elle soit. Un lieu envoyé, lui, est strict.
    const horsLieu = lieuDetecte === null ? undefined : porteLeNom
    if (pertinence !== null) return listerLignes(and(filtreCategorie, or(horsLieu, and(pertinence.condition, filtreLieu))), requete.page, now, { dabord: [pertinence.rang] })
    // Un lieu seul où il n'y a personne le dit (`sansResultatLocal`) ; celle qui porte ce nom ouvre alors `ailleurs`.
    if (await compterLignes(and(filtreCategorie, filtreLieu), now) === 0) return PERSONNE
    return listerLignes(and(filtreCategorie, or(horsLieu, filtreLieu)), requete.page, now, { dabord: [sqlRang([horsLieu])] })
  }
  const chercherAilleurs = async (): Promise<LigneFicheExplorer[]> => {
    const parTexte = sql`(${sqlDansTexte(saisie)})`
    // Un lieu seul, sans personne : qui porte ce nom, sinon le reste du pays.
    const condition = pertinence?.condition ?? or(porteLeNom, parTexte, paysDemande === undefined ? undefined : sqlDansPays(paysDemande))
    const rang = pertinence?.rang ?? sqlRang([porteLeNom, parTexte])
    return (await listerLignes(and(condition, filtreCategorie), 1, now, { dabord: [rang, ...memePaysDabord], parPage: EXPLORER_AILLEURS_MAX })).lignes
  }

  let ici = await chercherIci()
  let ailleurs = filtreLieu !== undefined && ici.total === 0 ? await chercherAilleurs() : []
  // Personne n'a tous les mots, ni ici ni ailleurs : les vitrines qui répondent aux plus parlants, et c'est dit.
  const proches = ici.total === 0 && ailleurs.length === 0 && terme !== null ? await evaluerProches(terme, filtreCategorie, now) : null
  if (proches !== null) {
    ici = await listerLignes(and(proches.condition, filtreCategorie, filtreLieu), requete.page, now, { dabord: proches.dabord })
    if (filtreLieu !== undefined && ici.total === 0) {
      ailleurs = (await listerLignes(and(proches.condition, filtreCategorie), 1, now, { dabord: [...proches.dabord, ...memePaysDabord], parPage: EXPLORER_AILLEURS_MAX })).lignes
    }
  }
  const personne = ici.total === 0 && ailleurs.length === 0
  // Un métier reconnu que personne n'exerce est bien écrit : rien à corriger.
  const metierConnu = pertinence?.categories.some((c) => c.lien === 'libelle' || c.lien === 'synonyme') ?? true
  const suggestion = personne && !metierConnu && terme !== null ? await suggererTerme(terme, compteurs) : undefined

  const lien = { mots: terme === null ? [] : motsUtiles(terme), duMetier: pertinence?.duMetier }
  const [resultats, cartesAilleurs] = await Promise.all([chargerCartesResultat(ici.lignes, lien), chargerCartesResultat(ailleurs, lien)])

  // « Domaines proches » : jamais celui qui est exactement la recherche (« Photographe » sous « photographe »).
  const racineCherchee = terme === null ? null : racineTerme(developperTerme(terme))
  const categories: ElementFilDTO[] = (pertinence?.categories ?? [])
    .filter((c) => c.racine !== racineCherchee && compteurDe(compteurs.categories, c.id).nombre > 0)
    .slice(0, EXPLORER_RECHERCHE_CATEGORIES_MAX)
    .map((c) => ({ slug: c.slug, libelle: c.libelle }))
  return {
    // Un seul caractère à côté du lieu n'est pas cherché : le terme est alors vide, comme pour un lieu seul.
    terme: lieuDetecte === null ? requete.q : resteUtile ? lieuDetecte.reste : '',
    resultats,
    total: ici.total,
    page: requete.page,
    pages: pagesExplorer(ici.total),
    categories,
    filtresDetectes: lieuDetecte?.filtres ?? {},
    sansResultatLocal: filtreLieu !== undefined && ici.total === 0,
    ailleurs: cartesAilleurs,
    ...(suggestion === undefined ? {} : { suggestion }),
    ...(proches === null || personne ? {} : { resultatsProches: true }),
  }
}
