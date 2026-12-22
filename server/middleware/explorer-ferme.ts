import { createError, defineEventHandler } from 'h3'
import { estCheminExplorer, explorerPublic } from '../services/explorer/ferme'

// Explorer v1 : EXPLORER_PUBLIC=false = 404 uniforme (même corps pour une page et pour l'API) sur `/explorer/**` et `/api/explorer/**`.
// Le sitemap d'Explorer (`/api/__sitemap__/explorer`) reste joignable et répond vide : le module sitemap ne doit pas échouer.
export default defineEventHandler((event) => {
  if (explorerPublic()) return
  if (!estCheminExplorer(event.path)) return
  throw createError({ statusCode: 404, statusMessage: 'Not Found' })
})
