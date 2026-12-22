// Explorer v1 : nombre de vitrines visibles par catégorie (sous-arbre compris), par pays et par ville, calculés par UN SEUL GROUP BY sur
// `sqlVitrineExplorable`, puis mis en cache dans Redis (EXPLORER_COMPTEURS_TTL_SECONDES). Source unique de l'accueil, des enfants d'une page, des
// propositions de recherche et du sitemap. Un échec de Redis ne coupe jamais Explorer : le compteur est alors recalculé (lecture seule, sans risque).
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { EXPLORER_COMPTEURS_CLE, EXPLORER_COMPTEURS_TTL_SECONDES } from '../../../shared/explorer'
import { db } from '../../utils/db'
import { redis } from '../../utils/redis'
import { sqlVitrineExplorable } from './visibilite'
import { vitrines } from '../../../shared/db/schema'

const schemaCompteur = z.object({ nombre: z.number().int().min(0), maj: z.string().nullable() })
const schemaCompteurs = z.object({
  total: schemaCompteur,
  categories: z.record(z.string(), schemaCompteur),
  pays: z.record(z.string(), schemaCompteur),
  villes: z.record(z.string(), schemaCompteur),
})

export type Compteur = z.infer<typeof schemaCompteur>
export type Compteurs = z.infer<typeof schemaCompteurs>

const VIDE: Compteur = { nombre: 0, maj: null }

/** Compteur d'une clé, ou zéro. */
export function compteurDe(table: Record<string, Compteur>, cle: string): Compteur {
  return table[cle] ?? VIDE
}

function ajouter(table: Record<string, Compteur>, cle: string, nombre: number, maj: string | null): void {
  const actuel = table[cle] ?? VIDE
  table[cle] = { nombre: actuel.nombre + nombre, maj: plusRecent(actuel.maj, maj) }
}

function plusRecent(a: string | null, b: string | null): string | null {
  if (a === null) return b
  if (b === null) return a
  return a >= b ? a : b
}

// `type` (pas `interface`) : `db.execute<T>` exige un `Record<string, unknown>`, qu'une interface ne satisfait pas.
type LigneGroupe = { metier: string, pays: string, ville: string | null, nombre: number, maj: Date }
type LigneCategorie = { id: string, parent_id: string | null }

/** Un seul GROUP BY (métier, pays, ville) sur les vitrines visibles, cumulé ensuite dans l'arbre des catégories (une centaine de lignes). */
export async function calculerCompteurs(now: Date): Promise<Compteurs> {
  const [groupes, categories] = await Promise.all([
    db.execute<LigneGroupe>(sql`
      SELECT ${vitrines.explorerMetierId} AS metier, upper(btrim(${vitrines.pays})) AS pays,
             -- la ville ne compte que si elle appartient au pays de la vitrine (comme la page de ville)
             (SELECT ev.id FROM explorer_villes ev WHERE ev.id = ${vitrines.explorerVilleId} AND ev.pays_code = upper(btrim(${vitrines.pays}))) AS ville,
             count(*)::int AS nombre, max(${vitrines.updatedAt}) AS maj
      FROM ${vitrines}
      WHERE ${sqlVitrineExplorable(now)}
      GROUP BY 1, 2, 3`),
    db.execute<LigneCategorie>(sql`SELECT id, parent_id FROM explorer_categories`),
  ])
  const parent = new Map(categories.rows.map((c) => [c.id, c.parent_id]))
  const resultat: Compteurs = { total: { nombre: 0, maj: null }, categories: {}, pays: {}, villes: {} }
  for (const ligne of groupes.rows) {
    const maj = new Date(ligne.maj).toISOString()
    resultat.total = { nombre: resultat.total.nombre + ligne.nombre, maj: plusRecent(resultat.total.maj, maj) }
    ajouter(resultat.pays, ligne.pays, ligne.nombre, maj)
    if (ligne.ville !== null) ajouter(resultat.villes, ligne.ville, ligne.nombre, maj)
    // Métier, catégorie, domaine : la vitrine compte dans toute la chaîne de ses ancêtres (3 niveaux au plus).
    for (let id: string | null | undefined = ligne.metier, profondeur = 0; id != null && profondeur < 3; id = parent.get(id), profondeur++) {
      ajouter(resultat.categories, id, ligne.nombre, maj)
    }
  }
  return resultat
}

async function lireCache(): Promise<Compteurs | null> {
  try {
    const brut = await redis.get(EXPLORER_COMPTEURS_CLE)
    if (brut === null) return null
    const lu = schemaCompteurs.safeParse(JSON.parse(brut))
    return lu.success ? lu.data : null
  } catch {
    return null
  }
}

async function ecrireCache(valeur: Compteurs): Promise<void> {
  try {
    await redis.set(EXPLORER_COMPTEURS_CLE, JSON.stringify(valeur), 'EX', EXPLORER_COMPTEURS_TTL_SECONDES)
  } catch (erreur) {
    console.error({ explorer: 'cache des compteurs indisponible', nom: erreur instanceof Error ? erreur.name : typeof erreur })
  }
}

/** Compteurs en cache (120 s), sinon recalculés. Retard toléré : au plus la durée du cache. */
export async function lireCompteurs(now: Date): Promise<Compteurs> {
  const cache = await lireCache()
  if (cache !== null) return cache
  const calcules = await calculerCompteurs(now)
  await ecrireCache(calcules)
  return calcules
}

/**
 * Vide le cache des compteurs : à appeler APRÈS le commit de toute action qui change la visibilité d'une vitrine (blocage, suspension,
 * publication, métier / ville / pays). Au mieux : une panne de Redis est journalisée, jamais une erreur pour l'appelant (le cache expire seul en 120 s).
 */
export async function invaliderCompteursExplorer(): Promise<void> {
  try {
    await redis.del(EXPLORER_COMPTEURS_CLE)
  } catch (erreur) {
    console.error({ explorer: 'invalidation des compteurs impossible', nom: erreur instanceof Error ? erreur.name : typeof erreur })
  }
}
