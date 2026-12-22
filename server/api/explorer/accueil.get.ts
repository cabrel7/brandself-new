import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { ipALimiter } from '#server/utils/explorer-entrees'
import { limiterExplorer } from '#server/services/explorer/limite'
import { lireAccueil } from '#server/services/explorer/listes'

export default defineApiHandler(async (event) => {
  await limiterExplorer(ipALimiter(event))
  setResponseHeader(event, 'Cache-Control', 'public, max-age=10')
  return lireAccueil(new Date())
})
