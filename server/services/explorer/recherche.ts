// Explorer v1 : recherche « de quoi avez-vous besoin ? ». Un terme trouve des catégories (libellé ou synonyme, par trigramme ou par sous-chaîne) ET
// leurs descendants, ou des vitrines dont `explorer_texte` (nom, métier, accroche, ville, sans accents) contient tous les mots. Aucune concaténation SQL :
// toute valeur est un paramètre ; `%`, `_` et `\` saisis sont échappés pour être lus littéralement. Ordre : rotation du jour, jamais de classement payant.
import { and, or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import {
  EXPLORER_PAR_PAGE,
  EXPLORER_RECHERCHE_CATEGORIES_MAX,
  EXPLORER_RECHERCHE_MIN,
  normaliserTerme,
} from '../../../shared/explorer'
import type { RechercheExplorerQuery } from '../../../shared/schemas/explorer'
import type { ElementFilDTO, RechercheDTO } from '../../../shared/dto/explorer'
import { vitrines } from '../../../shared/db/schema'
import { UnprocessableError } from '../../exceptions/http'
import { db } from '../../utils/db'
import { compteurDe, lireCompteurs } from './compteurs'
import { listerCartes } from './listes'

// Coût : une saisie de 2 caractères (minimum voulu par la spec) lance un ILIKE '%xx%' sur `explorer_texte` ; l'index GIN trigramme n'aide pas en dessous de
// 3 caractères (parcours séquentiel des seules vitrines visibles, borné par le limiteur de 60 requêtes par minute et par adresse). Accepté en v1.

/** Nombre maximal de mots exigés (au-delà, les suivants sont ignorés : requête bornée). */
const MOTS_MAX = 6

/** Échappe `\`, `%` et `_` : la saisie est lue littéralement par LIKE / ILIKE (échappement par défaut `\`). */
export function echapperLike(saisie: string): string {
  return saisie.replace(/[\\%_]/g, (c) => `\\${c}`)
}

// `type` (pas `interface`) : `db.execute<T>` exige un `Record<string, unknown>`, qu'une interface ne satisfait pas.
type CategorieTrouvee = { id: string, slug: string, libelle: string, score: number }

/** Catégories actives dont le libellé ou un synonyme ressemble au terme (trigramme) ou le contient. Les plus proches d'abord. */
async function categoriesTrouvees(terme: string): Promise<CategorieTrouvee[]> {
  const contient = `%${echapperLike(terme)}%`
  const resultat = await db.execute<CategorieTrouvee>(sql`
    SELECT c.id, c.slug, c.libelle,
           GREATEST(
             similarity(lower(f_unaccent(c.libelle)), ${terme}),
             coalesce((SELECT max(similarity(s.terme_normalise, ${terme})) FROM explorer_synonymes s WHERE s.categorie_id = c.id), 0)
           )::float AS score
    FROM explorer_categories c
    WHERE c.actif AND (
      lower(f_unaccent(c.libelle)) % ${terme} OR lower(f_unaccent(c.libelle)) ILIKE ${contient}
      OR EXISTS (SELECT 1 FROM explorer_synonymes s WHERE s.categorie_id = c.id AND (s.terme_normalise % ${terme} OR s.terme_normalise ILIKE ${contient})))
    ORDER BY score DESC, c.niveau DESC, c.ordre, c.id
    LIMIT 50`)
  return resultat.rows
}

function sqlSousArbreDe(ids: string[]): SQL {
  return sql`${vitrines.explorerMetierId} IN (
    WITH RECURSIVE sous AS (
      SELECT id FROM explorer_categories WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      UNION ALL
      SELECT c.id FROM explorer_categories c JOIN sous ON c.parent_id = sous.id
    ) SELECT id FROM sous)`
}

function sqlFiltres(requete: RechercheExplorerQuery): SQL[] {
  const filtres: SQL[] = []
  if (requete.categorie !== undefined) {
    filtres.push(sql`${vitrines.explorerMetierId} IN (
      WITH RECURSIVE sous AS (
        SELECT id FROM explorer_categories WHERE slug = ${requete.categorie} AND actif
        UNION ALL
        SELECT c.id FROM explorer_categories c JOIN sous ON c.parent_id = sous.id
      ) SELECT id FROM sous)`)
  }
  if (requete.pays !== undefined) filtres.push(sql`upper(btrim(${vitrines.pays})) = ${requete.pays.toUpperCase()}`)
  if (requete.ville !== undefined) {
    filtres.push(sql`${vitrines.explorerVilleId} IN (SELECT v.id FROM explorer_villes v WHERE v.slug = ${requete.ville} AND v.actif
      AND (${requete.pays ?? null}::text IS NULL OR v.pays_code = upper(${requete.pays ?? null}::text)))`)
  }
  return filtres
}

/** Résultats de la recherche : cartes de vitrines visibles + catégories proposées (celles qui ont au moins une vitrine). */
export async function rechercher(requete: RechercheExplorerQuery, now: Date): Promise<RechercheDTO> {
  const terme = normaliserTerme(requete.q)
  if (terme.length < EXPLORER_RECHERCHE_MIN) throw new UnprocessableError('RECHERCHE_INVALIDE')

  const trouvees = await categoriesTrouvees(terme)
  const mots = terme.split(' ').filter((mot) => mot.length >= EXPLORER_RECHERCHE_MIN).slice(0, MOTS_MAX)
  const motsExiges = mots.length === 0 ? [terme] : mots
  const parTexte = and(...motsExiges.map((mot) => sql`${vitrines.explorerTexte} ILIKE ${`%${echapperLike(mot)}%`}`))
  const condition = trouvees.length === 0 ? parTexte : or(sqlSousArbreDe(trouvees.map((c) => c.id)), parTexte)

  const { cartes, total } = await listerCartes(and(condition, ...sqlFiltres(requete)), requete.page, now)

  const compteurs = await lireCompteurs(now)
  const categories: ElementFilDTO[] = trouvees
    .filter((c) => compteurDe(compteurs.categories, c.id).nombre > 0)
    .slice(0, EXPLORER_RECHERCHE_CATEGORIES_MAX)
    .map((c) => ({ slug: c.slug, libelle: c.libelle }))
  return { resultats: cartes, total, page: requete.page, pages: Math.max(1, Math.ceil(total / EXPLORER_PAR_PAGE)), categories }
}
