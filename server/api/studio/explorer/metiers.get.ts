import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { readQueryWith } from '#server/utils/validation'
import { rechercherMetiers } from '#server/services/explorer/studio'
import { enforceLimit } from '#server/services/limiteur'
import { EXPLORER_METIERS_FENETRE_SECONDES, EXPLORER_METIERS_LIMITE_PAR_MINUTE } from '#shared/explorer'
import { schemaStudioMetiersQuery } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  const { user } = await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  await enforceLimit(`explorer-metiers:${user.id}`, EXPLORER_METIERS_LIMITE_PAR_MINUTE, EXPLORER_METIERS_FENETRE_SECONDES)
  const { q } = readQueryWith(event, schemaStudioMetiersQuery)
  return { metiers: await rechercherMetiers(q) }
})
