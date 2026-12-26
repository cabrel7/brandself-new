// Explorer : pertinence d'une recherche. Chaque vitrine reçoit le rang de sa MEILLEURE correspondance : métier affiché, catégorie du même nom, synonyme,
// métier voisin, puis texte (nom, accroche, ville, services). Le rang trie ; la rotation du jour ne départage que les égalités. Aucun critère de plan.
import { or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { vitrines } from '../../../shared/db/schema'
import { EXPLORER_RECHERCHE_MIN } from '../../../shared/explorer'
import { TERMINAISONS_METIER, estMotDeLiaison, racineTerme } from '../../../shared/explorer-termes'
import { db } from '../../utils/db'

/** Nombre maximal de mots exigés (au-delà, les suivants sont ignorés : requête bornée). */
const MOTS_MAX = 6
/** Catégories retenues au plus pour une recherche. */
const CATEGORIES_MAX = 50
/** Un nom de métier plus court ne se cherche pas à l'intérieur d'une phrase. */
const METIER_LONGUEUR_MIN = 3

/** Échappe `\`, `%` et `_` : la saisie est lue littéralement par LIKE / ILIKE (échappement par défaut `\`). */
export function echapperLike(saisie: string): string {
  return saisie.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/** Jumeau SQL de `racineTerme` (shared/explorer-termes.ts), prouvé égal par explorer-api-recherche-justesse.test.ts. */
export function sqlRacineTerme(texte: SQL): SQL {
  const mots = sql`btrim(regexp_replace(lower(f_unaccent(${texte})), '[^a-z0-9]+', ' ', 'g'))`
  return TERMINAISONS_METIER.reduce((sortie, [motif, remplacement]) => sql`regexp_replace(${sortie}, ${`${motif}\\M`}::text, ${remplacement.replace('$', '\\')}::text, 'g')`, mots)
}

/** `phrase` contient `mots`, en mots entiers. Les deux côtés sont des racines (lettres, chiffres, espaces) : aucun joker possible. */
export function sqlContientMots(phrase: SQL, mots: SQL): SQL {
  return sql`(' ' || ${phrase} || ' ') LIKE ('% ' || ${mots} || ' %')`
}

/** Mots cherchés, sans les mots de liaison (sauf s'il n'y a qu'eux). */
export function motsUtiles(terme: string): string[] {
  const mots = terme.split(' ').filter((mot) => mot.length >= EXPLORER_RECHERCHE_MIN)
  const pleins = mots.filter((mot) => !estMotDeLiaison(mot))
  const retenus = (pleins.length > 0 ? pleins : mots).slice(0, MOTS_MAX)
  return retenus.length === 0 ? [terme] : retenus
}

// `type` (pas `interface`) : `db.execute<T>` exige un `Record<string, unknown>`, qu'une interface ne satisfait pas.
type LigneCategorie = { id: string, slug: string, libelle: string, racine: string, meme_libelle: boolean, meme_synonyme: boolean, cite: string | null, contient: boolean, score: number }
type Lien = 'libelle' | 'synonyme' | 'voisin'
export interface CategorieTrouvee { id: string, slug: string, libelle: string, racine: string, lien: Lien }

/**
 * Catégories actives liées au terme, les plus sûres d'abord. La ressemblance (trigramme) ne sert qu'à pardonner une faute de frappe : dès qu'un métier est
 * reconnu, ceux qui lui ressemblent seulement (« graphiste » pour « photographe ») sont écartés.
 */
export async function trouverCategories(terme: string): Promise<CategorieTrouvee[]> {
  const racine = racineTerme(terme)
  const contient = `%${echapperLike(terme)}%`
  const { rows } = await db.execute<LigneCategorie>(sql`
    WITH termes AS (
      SELECT id AS categorie_id, true AS est_libelle, lower(f_unaccent(libelle)) AS terme, ${sqlRacineTerme(sql`libelle`)} AS racine FROM explorer_categories
      UNION ALL
      SELECT categorie_id, false, terme_normalise, ${sqlRacineTerme(sql`terme_normalise`)} FROM explorer_synonymes
    ), juges AS (
      SELECT t.*, (length(t.racine) >= ${METIER_LONGUEUR_MIN} AND ${sqlContientMots(sql`${racine}::text`, sql`t.racine`)}) AS cite,
             t.terme ILIKE ${contient} AS contient, t.terme % ${terme} AS ressemble, similarity(t.terme, ${terme}) AS score
      FROM termes t
    )
    SELECT c.id, c.slug, c.libelle, max(j.racine) FILTER (WHERE j.est_libelle) AS racine,
           bool_or(j.est_libelle AND j.racine = ${racine}) AS meme_libelle, bool_or(j.racine = ${racine}) AS meme_synonyme,
           (array_agg(j.racine ORDER BY length(j.racine) DESC) FILTER (WHERE j.cite))[1] AS cite,
           bool_or(j.contient) AS contient, max(j.score)::float AS score
    FROM explorer_categories c JOIN juges j ON j.categorie_id = c.id
    WHERE c.actif
    GROUP BY c.id
    HAVING bool_or(j.racine = ${racine} OR j.cite OR j.contient OR j.ressemble)
    ORDER BY score DESC, c.niveau DESC, c.ordre, c.id`)

  const exact = rows.some((l) => l.meme_synonyme)
  // Sans égalité, le métier cité dans la phrase (« photographe mariage ») : le nom le plus long est le plus précis.
  const plusLong = exact ? 0 : Math.max(0, ...rows.map((l) => l.cite?.length ?? 0))
  const lienDe = (l: LigneCategorie): Lien | null => {
    if (l.meme_libelle) return 'libelle'
    if (l.meme_synonyme) return 'synonyme'
    if (plusLong > 0 && l.cite?.length === plusLong) return l.cite === l.racine ? 'libelle' : 'synonyme'
    if (l.contient || (!exact && l.cite !== null)) return 'voisin'
    return null
  }
  const juges = rows.map((l) => ({ id: l.id, slug: l.slug, libelle: l.libelle, racine: l.racine, lien: lienDe(l) }))
  const surs = juges.filter((c): c is CategorieTrouvee => c.lien !== null)
  const retenues = surs.length > 0 ? surs : juges.map((c): CategorieTrouvee => ({ ...c, lien: 'voisin' }))
  const poids: Record<Lien, number> = { libelle: 0, synonyme: 1, voisin: 2 }
  return retenues.sort((a, b) => poids[a.lien] - poids[b.lien]).slice(0, CATEGORIES_MAX)
}

/** Vitrines rattachées à l'une de ces catégories ou à leurs descendantes. */
export function sqlSousArbreDe(ids: string[]): SQL {
  return sql`${vitrines.explorerMetierId} IN (
    WITH RECURSIVE sous AS (
      SELECT id FROM explorer_categories WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      UNION ALL
      SELECT c.id FROM explorer_categories c JOIN sous ON c.parent_id = sous.id
    ) SELECT id FROM sous)`
}

/** Tous les mots se trouvent dans le nom, le métier, l'accroche, la ville ou le titre d'un service actif. */
export function sqlDansTexte(terme: string): SQL {
  return sql.join(motsUtiles(terme).map((mot) => {
    const contient = `%${echapperLike(mot)}%`
    return sql`(${vitrines.explorerTexte} ILIKE ${contient}
      OR EXISTS (SELECT 1 FROM services ext WHERE ext.vitrine_id = ${vitrines.id} AND ext.actif AND lower(f_unaccent(ext.titre)) ILIKE ${contient}))`
  }), sql` AND `)
}

export interface Pertinence {
  /** Vitrines trouvées (sans la visibilité, ajoutée par la liste). */
  condition: SQL
  /** Rang de la meilleure correspondance, 0 = la meilleure. */
  rang: SQL
  categories: CategorieTrouvee[]
}

export async function evaluerPertinence(terme: string): Promise<Pertinence> {
  const categories = await trouverCategories(terme)
  const metierAffiche = sqlRacineTerme(sql`${vitrines.metier}`)
  const tousLesMots = racineTerme(terme).split(' ').filter((mot) => mot !== '' && !estMotDeLiaison(mot)).slice(0, MOTS_MAX)
  const reconnues = categories.filter((c) => c.lien !== 'voisin')
  const idsDe = (lien: Lien): string[] => categories.filter((c) => c.lien === lien).map((c) => c.id)

  const niveaux: Array<SQL | undefined> = [
    // 1. Le métier affiché dit tout ce qui est cherché.
    tousLesMots.length === 0 ? undefined : sql.join(tousLesMots.map((mot) => sqlContientMots(metierAffiche, sql`${mot}::text`)), sql` AND `),
    // 2. Le métier affiché porte le nom du métier reconnu (« coiffure » : un coiffeur avant un barbier).
    reconnues.length === 0 ? undefined : or(...reconnues.map((c) => sqlContientMots(metierAffiche, sql`${c.racine}::text`))),
    // 3 à 5. La catégorie de la vitrine : même nom, synonyme, voisine.
    ...(['libelle', 'synonyme', 'voisin'] as const).map((lien) => (idsDe(lien).length === 0 ? undefined : sqlSousArbreDe(idsDe(lien)))),
    // 6. Le texte.
    sqlDansTexte(terme),
  ]
  const conditions = niveaux.flatMap((condition, rang) => (condition === undefined ? [] : [{ condition: sql`(${condition})`, rang }]))
  return {
    condition: sql`(${sql.join(conditions.map((c) => c.condition), sql` OR `)})`,
    rang: sql`CASE ${sql.join(conditions.map((c) => sql`WHEN ${c.condition} THEN ${sql.raw(String(c.rang))}`), sql` `)} ELSE ${sql.raw(String(niveaux.length))} END`,
    categories,
  }
}
