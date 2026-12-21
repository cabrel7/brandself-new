import { defineApiHandler } from '#server/utils/api'
import { repondreVarianteMedia } from '#server/utils/media-route'

// HEAD répond comme GET (mêmes en-têtes, y compris content-length) ; le serveur HTTP retire le corps.
export default defineApiHandler((event) => repondreVarianteMedia(event))
