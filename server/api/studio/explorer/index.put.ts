import { setResponseHeader } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { readBodyWith } from '#server/utils/validation'
import { changerInterrupteur } from '#server/services/explorer/studio'
import { schemaStudioExplorerPut } from '#shared/schemas/explorer'

export default defineApiHandler(async (event) => {
  const { user } = await requireUserSession(event)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { actif } = await readBodyWith(event, schemaStudioExplorerPut)
  return { explorer: await changerInterrupteur(user.id, actif) }
})
