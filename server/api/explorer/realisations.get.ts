import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { ipALimiter, lireQueryExplorer } from '#server/utils/explorer-entrees'
import { limiterExplorer } from '#server/services/explorer/limite'
import { listerRealisations } from '#server/services/explorer/realisations'
import { schemaRealisationsExplorerQuery } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  await limiterExplorer(ipALimiter(event))
  const requete = lireQueryExplorer(event, schemaRealisationsExplorerQuery)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=10')
  return listerRealisations(requete, new Date())
})
