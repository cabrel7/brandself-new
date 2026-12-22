import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { ipALimiter, lireParamsExplorer, lireQueryExplorer } from '#server/utils/explorer-entrees'
import { limiterExplorer } from '#server/services/explorer/limite'
import { lireLieuVille } from '#server/services/explorer/listes'
import { schemaLieuParam, schemaPageExplorerQuery } from '#shared/schemas/explorer'
import { NotFoundError } from '#server/exceptions/http'

export default defineApiHandler(async (event) => {
  await limiterExplorer(ipALimiter(event))
  const { pays, ville } = lireParamsExplorer(event, schemaLieuParam, 'LIEU_INTROUVABLE')
  if (ville === undefined) throw new NotFoundError('LIEU_INTROUVABLE')
  const { page } = lireQueryExplorer(event, schemaPageExplorerQuery)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=10')
  return lireLieuVille(pays, ville, page, new Date())
})
