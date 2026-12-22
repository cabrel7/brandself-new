import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { ipALimiter, lireParamsExplorer, lireQueryExplorer } from '#server/utils/explorer-entrees'
import { limiterExplorer } from '#server/services/explorer/limite'
import { lireCategorie } from '#server/services/explorer/listes'
import { schemaCategorieParam, schemaPageExplorerQuery } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  await limiterExplorer(ipALimiter(event))
  const { slug } = lireParamsExplorer(event, schemaCategorieParam, 'CATEGORIE_INTROUVABLE')
  const { page } = lireQueryExplorer(event, schemaPageExplorerQuery)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=10')
  return lireCategorie(slug, page, new Date())
})
