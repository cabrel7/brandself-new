// Explorer : que proposer quand personne ne répond à une recherche. Un terme RÉEL qui ressemble à la saisie (« mariage » pour « massage »), jamais présenté comme
// un résultat ; ou les vitrines qui répondent aux mots les plus parlants (« robe de mariée » : robe, mariée), annoncées comme proches.
import { and, or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { vitrines } from '../../../shared/db/schema'
import { db } from '../../utils/db'
import { compteurDe } from './compteurs'
import type { Compteurs } from './compteurs'
import { motsUtiles, sqlReprendMot, sqlMots } from './pertinence'
import { sqlVitrineExplorable } from './visibilite'

/** Ressemblance minimale d'une suggestion (seuil usuel de pg_trgm) : en dessous, le rapprochement n'a pas de sens. */
const SEUIL_SUGGESTION = 0.3
/** Termes lus au plus : les premiers peuvent n'être exercés par personne. */
const SUGGESTIONS_LUES = 20
/** Un mot plus court ne suffit pas à rapprocher une vitrine. */
const MOT_PARLANT_MIN = 3
/** Un mot est aussi parlant que le plus rare s'il n'est pas plus de N fois plus courant. */
const ECART_DE_RARETE_MAX = 2

/** Le nom de métier ou le synonyme le plus ressemblant, en minuscules, parmi ceux qui mènent à une vitrine visible. `terme` est normalisé. */
export async function suggererTerme(terme: string, compteurs: Compteurs): Promise<string | undefined> {
  const { rows } = await db.execute<{ libelle: string, categorie_id: string }>(sql`
    SELECT libelle, categorie_id FROM (
      SELECT id AS categorie_id, libelle, lower(f_unaccent(libelle)) AS terme, 0 AS priorite FROM explorer_categories WHERE actif
      UNION ALL
      SELECT s.categorie_id, s.terme, s.terme_normalise, 1 FROM explorer_synonymes s JOIN explorer_categories c ON c.id = s.categorie_id AND c.actif
    ) termes
    WHERE similarity(terme, ${terme}) >= ${SEUIL_SUGGESTION}::real
    ORDER BY similarity(terme, ${terme}) DESC, priorite, terme, categorie_id
    LIMIT ${SUGGESTIONS_LUES}`)
  return rows.find((l) => compteurDe(compteurs.categories, l.categorie_id).nombre > 0)?.libelle.toLocaleLowerCase('fr')
}

export interface Proches {
  condition: SQL
  /** Ordre : le plus de mots repris, puis le premier mot de la saisie (en français, il nomme la chose cherchée). */
  dabord: SQL[]
}

/**
 * Second passage, quand aucune vitrine n'a TOUS les mots : celles qui en ont un des plus rares, dans leur métier, leur accroche ou le titre d'un service. Le NOM n'est
 * pas lu : une autre « Amadou » n'est pas proche de la personne cherchée. null si la saisie n'a qu'un mot parlant ou si aucun n'est connu.
 */
export async function evaluerProches(terme: string, filtre: SQL | undefined, now: Date): Promise<Proches | null> {
  const mots = motsUtiles(terme).filter((mot) => mot.replace(/[^a-z0-9]/g, '').length >= MOT_PARLANT_MIN)
  if (mots.length < 2) return null
  const presentation = sqlMots(sql`${vitrines.metier} || ' ' || coalesce(${vitrines.accroche}, '')`)
  const conditions = mots.map((mot) => sql`(${sqlReprendMot(presentation, mot)}
    OR EXISTS (SELECT 1 FROM services exm WHERE exm.vitrine_id = ${vitrines.id} AND exm.actif AND ${sqlReprendMot(sqlMots(sql`exm.titre`), mot)}))`)
  const comptes = sql.join(conditions.map((condition) => sql`count(*) FILTER (WHERE ${condition})::int`), sql`, `)
  const { rows } = await db.execute<{ nombres: number[] }>(sql`SELECT ARRAY[${comptes}] AS nombres FROM ${vitrines} WHERE ${and(sqlVitrineExplorable(now), filtre)}`)
  const nombres = rows[0]?.nombres ?? []
  const connus = nombres.filter((nombre) => nombre > 0)
  if (connus.length === 0) return null
  const plafond = Math.min(...connus) * ECART_DE_RARETE_MAX
  const parlants = conditions.filter((_, i) => (nombres[i] ?? 0) > 0 && (nombres[i] ?? 0) <= plafond)
  const repris = sql.join(parlants.map((condition) => sql`${condition}::int`), sql` + `)
  return { condition: sql`(${or(...parlants)})`, dabord: [sql`(${repris}) DESC`, ...parlants.slice(0, 1).map((condition) => sql`${condition} DESC`)] }
}
