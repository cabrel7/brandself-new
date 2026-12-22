import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { lireStudioExplorer } from '#server/services/explorer/studio'

// État d'Explorer pour le propriétaire de la vitrine de la session : jamais mis en cache (il porte le motif d'une exclusion).
export default defineApiHandler(async (event) => {
  const { user } = await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return { explorer: await lireStudioExplorer(user.id) }
})
