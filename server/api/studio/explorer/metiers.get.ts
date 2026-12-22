import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { readQueryWith } from '#server/utils/validation'
import { rechercherMetiers } from '#server/services/explorer/studio'
import { schemaStudioMetiersQuery } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { q } = readQueryWith(event, schemaStudioMetiersQuery)
  return { metiers: await rechercherMetiers(q) }
})
