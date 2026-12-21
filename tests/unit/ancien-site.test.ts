// Anciennes adresses de l'ancien site du domaine (blog 2018-2022) : 410 Gone, sans jamais gêner une vitrine.
import { describe, expect, it } from 'vitest'
import { estAncienneAdresse } from '../../shared/ancien-site'
import { fakeEvent } from '../support/h3'

const middleware = () => import('../../server/middleware/01-ancien-site').then((module) => module.default)

describe('estAncienneAdresse', () => {
  it.each([
    '/tag/lifestyle/feed/',
    '/Type2/photoshoot/feed/',
    '/Type2/photoshoot',
    '/tag/lifestyle',
    '/category/news',
    '/author/admin',
    '/wp-content/uploads/2019/01/photo.jpg',
    '/wp-includes/js/jquery.js',
    '/wp-json/wp/v2/posts',
    '/wp-admin/admin-ajax.php',
    '/xmlrpc.php',
    '/dossier/feed',
    '/cabrel-levis/feed',
    '/cabrel-levis/feed/?x=1',
    '/TAG/Lifestyle/Feed',
    '/tag/%E0%A4%A',
  ])('should answer 410 for the old address %s', (chemin) => {
    expect(estAncienneAdresse(chemin)).toBe(true)
  })

  it.each([
    '/cabrel-levis',
    '/cabrel-levis/services',
    '/cabrel-levis/services/consultation',
    '/cabrel-levis/realisations/mon-projet',
    '/cabrel-levis/agenda',
    '/cabrel-levis/contact',
    '/cabrel-levis/reserver/confirmation',
    '/l/cabrel-levis',
    '/tarifs',
    '/studio/liens',
    '/api/public/cabrel-levis',
    '/_nuxt/entry.js',
    '/medias/abc/800.webp',
    '/sitemap.xml',
    '/',
    '',
  ])('should leave %s alone', (chemin) => {
    expect(estAncienneAdresse(chemin)).toBe(false)
  })

  it('should keep a vitrine whose username is tag, category, author or feed working', () => {
    for (const chemin of [
      '/tag', '/tag/', '/tag/services', '/tag/realisations/xyz', '/tag/agenda', '/tag/contact', '/tag/reserver/confirmation',
      '/category/services', '/author/realisations/mon-projet', '/feed', '/feed/services', '/feed/contact',
    ]) {
      expect(estAncienneAdresse(chemin), chemin).toBe(false)
    }
  })

  it('should never answer 410 on an application route, whatever the end of the path', () => {
    for (const chemin of [
      '/api/feed', '/api/public/x/feed', '/studio/feed', '/admin/feed', '/mcp/feed', '/medias/feed', '/medias/0b9d4f3a-1111-4222-8333-444455556666/feed',
      '/_nuxt/feed', '/_ipx/feed', '/__sitemap__/feed', '/.well-known/feed', '/brand/feed', '/landing/feed', '/connexion/feed', '/sitemap/feed',
      '/API/feed', '/Studio/Feed', '/robots.txt', '/llms.txt', '/sitemap.xml', '/sw.js',
    ]) {
      expect(estAncienneAdresse(chemin), chemin).toBe(false)
    }
    // L'ancien blog, lui, n'est pas une route de l'application.
    expect(estAncienneAdresse('/blog/feed')).toBe(true)
  })

  it('should keep a service or a realisation whose slug is feed', () => {
    expect(estAncienneAdresse('/cabrel-levis/services/feed')).toBe(false)
    expect(estAncienneAdresse('/cabrel-levis/realisations/feed')).toBe(false)
    expect(estAncienneAdresse('/tag/services/feed')).toBe(false)
  })

  it('should keep a vitrine named type2 (lowercase) while the exact-case old prefix is gone', () => {
    expect(estAncienneAdresse('/type2')).toBe(false)
    expect(estAncienneAdresse('/type2/services')).toBe(false)
    expect(estAncienneAdresse('/type2/inconnu')).toBe(false)
    expect(estAncienneAdresse('/Type2/services')).toBe(false)
    expect(estAncienneAdresse('/Type2')).toBe(false)
  })
})

describe('middleware 01-ancien-site', () => {
  it('should answer 410 with a sober body, noindex and a long cache on a GET', async () => {
    const handler = await middleware()
    const evenement = fakeEvent({ url: '/Type2/photoshoot/feed/' })

    const corps = handler(evenement)

    expect(evenement.node.res.statusCode).toBe(410)
    expect(evenement.node.res.getHeader('x-robots-tag')).toBe('noindex')
    expect(evenement.node.res.getHeader('cache-control')).toBe('public, max-age=2592000')
    expect(String(evenement.node.res.getHeader('content-type'))).toContain('text/plain')
    expect(corps).toBe('Cette page n’existe plus.\n')
  })

  it('should answer 410 on a HEAD too', async () => {
    const handler = await middleware()
    const evenement = fakeEvent({ method: 'HEAD', url: '/tag/lifestyle/feed/' })
    handler(evenement)
    expect(evenement.node.res.statusCode).toBe(410)
  })

  it('should leave a vitrine, a POST and an application route untouched', async () => {
    const handler = await middleware()
    for (const [method, url] of [['GET', '/tag/services'], ['GET', '/cabrel-levis'], ['POST', '/tag/lifestyle/feed'], ['GET', '/api/public/x']] as const) {
      const evenement = fakeEvent({ method, url })
      expect(handler(evenement), `${method} ${url}`).toBeUndefined()
      expect(evenement.node.res.statusCode).toBe(200)
    }
  })

  it('should run before the canonical redirect (alphabetical order of server/middleware)', async () => {
    const { readdirSync } = await import('node:fs')
    const noms = readdirSync('server/middleware').sort()
    expect(noms.indexOf('01-ancien-site.ts')).toBeGreaterThan(noms.indexOf('00-hote.ts'))
    expect(noms.indexOf('01-ancien-site.ts')).toBeLessThan(noms.indexOf('canonique.ts'))
  })
})
