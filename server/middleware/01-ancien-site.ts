// Anciennes adresses de l'ancien site du domaine (blog 2018-2022) : 410 Gone, corps sobre, noindex, cache long.
// Passe APRÈS 00-hote et AVANT canonique.ts (ordre alphabétique) : sans cela, `/Type2/photoshoot/feed/` serait d'abord
// redirigé en 301 vers `/type2/photoshoot/feed`, puis seulement refusé. La décision est pure : shared/ancien-site.ts.
// Ne s'applique qu'aux GET/HEAD ; jamais sur une route de l'application ni une vitrine (voir `estAncienneAdresse`).
import { defineEventHandler, setResponseHeaders, setResponseStatus } from 'h3'
import type { H3Event } from 'h3'
import { estAncienneAdresse } from '../../shared/ancien-site'

const STATUT_GONE = 410
const CACHE_ANCIEN_SITE = 'public, max-age=2592000'
const CORPS_GONE = 'Cette page n’existe plus.\n'

export default defineEventHandler((event: H3Event): string | undefined => {
  const { method, path } = event
  if (method !== 'GET' && method !== 'HEAD') return undefined
  if (!estAncienneAdresse(path)) return undefined
  setResponseStatus(event, STATUT_GONE)
  setResponseHeaders(event, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': CACHE_ANCIEN_SITE,
    'X-Robots-Tag': 'noindex',
  })
  return CORPS_GONE
})
