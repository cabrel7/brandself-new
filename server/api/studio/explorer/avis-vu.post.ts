import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { readBodyWith } from '#server/utils/validation'
import { marquerAvisVu } from '#server/services/explorer/studio'
import { schemaStudioAvisVu } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  const { user } = await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  await readBodyWith(event, schemaStudioAvisVu)
  return { explorer: await marquerAvisVu(user.id) }
})
