import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { ipALimiter, lireQueryExplorer } from '#server/utils/explorer-entrees'
import { listerProfessionnels } from '#server/services/explorer/catalogue'
import { limiterExplorer } from '#server/services/explorer/limite'
import { schemaProfessionnelsExplorerQuery } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  await limiterExplorer(ipALimiter(event))
  const requete = lireQueryExplorer(event, schemaProfessionnelsExplorerQuery)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=10')
  return listerProfessionnels(requete, new Date())
})
