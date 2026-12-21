import { getRequestHeader, sendNoContent, setResponseHeader, setResponseHeaders } from 'h3'
import type { H3Event } from 'h3'

const NOT_MODIFIED = 304
const CACHE_CONTROL = 'public, max-age=31536000, immutable'
const WEAK_PREFIX = 'W/'

function matchesEtag(header: string | undefined, etag: string): boolean {
  if (!header) return false
  return header.split(',').some((candidate) => {
    const value = candidate.trim()
    return value === '*' || value.replace(WEAK_PREFIX, '') === etag
  })
}

/**
 * Réponse d'une variante d'image : le contenu d'un id donné ne change jamais (URL-capacité
 * immuable), d'où le cache d'un an. 304 si l'ETag du navigateur correspond.
 */
export function sendMediaVariant(
  event: H3Event,
  mediaId: string,
  width: number | string,
  data: Buffer,
  contentType = 'image/webp',
) {
  const etag = `"${mediaId}-${width}"`
  setResponseHeaders(event, {
    'Content-Type': contentType,
    'Cache-Control': CACHE_CONTROL,
    'X-Content-Type-Options': 'nosniff',
    ETag: etag,
  })
  if (matchesEtag(getRequestHeader(event, 'if-none-match'), etag)) {
    return sendNoContent(event, NOT_MODIFIED)
  }
  // HEAD réutilise cette réponse : la longueur annoncée est celle du corps d'un GET (le corps lui-même est retiré).
  setResponseHeader(event, 'Content-Length', data.length)
  return data
}
