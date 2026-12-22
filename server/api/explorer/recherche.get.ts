import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { ipALimiter, lireQueryExplorer } from '#server/utils/explorer-entrees'
import { limiterExplorer } from '#server/services/explorer/limite'
import { rechercher } from '#server/services/explorer/recherche'
import { schemaRechercheExplorerQuery } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  await limiterExplorer(ipALimiter(event))
  const requete = lireQueryExplorer(event, schemaRechercheExplorerQuery)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return rechercher(requete, new Date())
})
