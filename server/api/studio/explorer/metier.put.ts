import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { readBodyWith } from '#server/utils/validation'
import { choisirMetier } from '#server/services/explorer/studio'
import { schemaStudioMetierPut } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  const { user } = await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { metierId } = await readBodyWith(event, schemaStudioMetierPut)
  return { explorer: await choisirMetier(user.id, metierId) }
})
