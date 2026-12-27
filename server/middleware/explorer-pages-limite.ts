import { setResponseHeader } from 'h3'
import { limiterPagesExplorer } from '../services/explorer/limite'
import { defineApiHandler } from '../utils/api'
import { estPageExplorerALimiter, ipALimiter } from '../utils/explorer-entrees'

// Explorer : `/explorer/recherche?…`, `/services?…`, `/professionnels?…` et `/realisations?…` lancent tout leur SQL à chaque visite, par un appel interne que la limite
// de l'API ne voit pas. Même adresse de visiteur que l'API (`getClientIp`, derrière nginx), compteur à part ; 429 et `Retry-After` au-delà. Une page sans paramètre
// n'est jamais comptée. Passe après `explorer-ferme.ts` (ordre alphabétique) : Explorer fermé reste un 404.
export default defineApiHandler(async (event) => {
  if (!estPageExplorerALimiter(event.method, event.path)) return
  try {
    await limiterPagesExplorer(ipALimiter(event))
  } catch (erreur) {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    throw erreur
  }
})
