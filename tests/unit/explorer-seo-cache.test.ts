import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CACHE_HTML_ROUTES, estRouteCacheable, NOINDEX_ROUTES } from '../../shared/seo'

// Explorer v1 : microcache HTML des pages indexables seulement (accueil, catégories, lieux), jamais d'URL à paramètres, de recherche ni de favoris.

describe('microcache HTML d’Explorer', () => {
  it('should list the Explorer routes in CACHE_HTML_ROUTES', () => {
    expect(CACHE_HTML_ROUTES).toEqual(expect.arrayContaining(['/explorer', '/explorer/categories/:slug', '/explorer/lieux/:pays', '/explorer/lieux/:pays/:ville']))
    expect(CACHE_HTML_ROUTES).not.toContain('/explorer/recherche')
  })

  it.each(['/explorer', '/explorer/', '/explorer/categories/cardiologue', '/explorer/categories/soins-dentaires', '/explorer/lieux/cm', '/explorer/lieux/cm/douala'])(
    'should cache %s', (chemin) => {
      expect(estRouteCacheable(chemin)).toBe(true)
    })

  it.each([
    '/explorer?utm=1', '/explorer/categories/cardiologue?page=2', '/explorer/lieux/cm/douala?page=2', '/explorer/recherche', '/explorer/recherche?q=cardio',
    '/explorer/favoris', '/explorer/professionnels', '/explorer/services', '/explorer/realisations', '/explorer/categories', '/explorer/categories/',
    '/explorer/lieux', '/explorer/categories/Mauvais_Slug', '/explorer/categories/a/b', '/explorer/lieux/cm/douala/x', '/explorer/lieux/cmr', '/explorer/lieux/c',
    '/api/explorer/accueil', '/api/__sitemap__/explorer', '/explorer/categories/cardiologue#x',
  ])('should NOT cache %s', (chemin) => {
    expect(estRouteCacheable(chemin)).toBe(false)
  })

  it('should keep the existing cacheable routes unchanged', () => {
    for (const chemin of ['/', '/tarifs', '/dr-cabrel', '/dr-cabrel/services']) expect(estRouteCacheable(chemin)).toBe(true)
    // `/explorerx` est un identifiant de vitrine valide (seul `explorer` est réservé).
    expect(estRouteCacheable('/explorerx')).toBe(true)
    for (const chemin of ['/studio', '/connexion']) expect(estRouteCacheable(chemin)).toBe(false)
  })
})

describe('robots d’Explorer', () => {
  it('should send noindex on the search and favourites pages (the data-dependent pages carry their own robots rule)', () => {
    expect(NOINDEX_ROUTES['/explorer/recherche']).toBe('noindex, follow')
    expect(NOINDEX_ROUTES['/explorer/favoris']).toBe('noindex, nofollow')
  })
})

describe('nuxt.config : sitemap d’Explorer', () => {
  it('should declare an `explorer` sitemap fed by /api/__sitemap__/explorer', () => {
    const source = readFileSync(resolve(__dirname, '../../nuxt.config.ts'), 'utf8')
    expect(source).toMatch(/explorer:\s*\{\s*sources:\s*\['\/api\/__sitemap__\/explorer'\]\s*\}/)
  })
})
