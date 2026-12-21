import { defineApiHandler } from '#server/utils/api'
import { repondreVarianteMedia } from '#server/utils/media-route'

export default defineApiHandler((event) => repondreVarianteMedia(event))
