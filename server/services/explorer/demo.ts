// Explorer et vitrines de démonstration. Tant qu'UNE vitrine dont le nom commence par `demo-` existe (seed de recette mis en ligne pour
// qu'un collaborateur teste), aucune page d'Explorer n'est indexable ni annoncée au sitemap : leurs listes montrent ces fausses vitrines, et
// le nombre de vraies vitrines peut franchir le seuil d'indexation pendant ce temps. La règle disparaît d'elle-même quand la dernière
// vitrine de démonstration est supprimée : aucun changement de code ni de configuration au lancement.
// Les pages d'une vitrine de démonstration portent leur propre directive (shared/seo.ts : `directiveRobotsPage`) et sont retirées du
// sitemap des vitrines (services/seo-sitemap.ts).
import { like } from 'drizzle-orm'
import { vitrines } from '../../../shared/db/schema'
import { PREFIXE_USERNAME_DEMO } from '../../../shared/demo'
import { db } from '../../utils/db'

/**
 * Une page d'Explorer est servie à chaque visite : la présence de démonstration est relue au plus toutes les 5 s (comme les autres lectures de
 * configuration). Vider la démonstration rouvre donc l'indexation en quelques secondes, et un test de bout en bout n'attend pas une minute.
 */
const DUREE_MEMOIRE_MS = 5_000

let memoire: { valeur: boolean, lueLe: number } | null = null

/**
 * Vrai si au moins une vitrine de démonstration existe, publiée ou non. En cas d'échec de lecture : vrai (on n'indexe pas dans le doute),
 * sans mémoriser ce résultat, pour relire dès la requête suivante.
 */
export async function explorerContientDemo(maintenant: number = Date.now()): Promise<boolean> {
  if (memoire !== null && maintenant - memoire.lueLe < DUREE_MEMOIRE_MS) return memoire.valeur
  try {
    const [ligne] = await db.select({ id: vitrines.id }).from(vitrines).where(like(vitrines.username, `${PREFIXE_USERNAME_DEMO}%`)).limit(1)
    memoire = { valeur: ligne !== undefined, lueLe: maintenant }
    return memoire.valeur
  } catch (erreur) {
    console.error({ explorer: 'lecture_vitrines_demo_impossible', nom: erreur instanceof Error ? erreur.name : typeof erreur })
    return true
  }
}

/** Oublie la réponse mémorisée (tests, et vidage de la démonstration : la règle s'arrête alors sans attendre la minute). */
export function reinitialiserCacheDemo(): void {
  memoire = null
}
