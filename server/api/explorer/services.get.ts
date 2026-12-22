import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { ipALimiter, lireQueryExplorer } from '#server/utils/explorer-entrees'
import { listerServices } from '#server/services/explorer/catalogue'
import { limiterExplorer } from '#server/services/explorer/limite'
import { schemaServicesExplorerQuery } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  await limiterExplorer(ipALimiter(event))
  const requete = lireQueryExplorer(event, schemaServicesExplorerQuery)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=10')
  return listerServices(requete, new Date())
})
