// /sitemap.xml : redirection PERMANENTE (301) vers l'index. Le module @nuxtjs/sitemap pose lui-même une règle
// `redirect: '/sitemap_index.xml'` (statut par défaut de Nitro : 307) ; `forcerRedirectionSitemap` la remplace au hook `nitro:config`.
import { describe, expect, it } from 'vitest'
import { ROBOTS_SITEMAP_CHEMIN, forcerRedirectionSitemap, type RegleRedirection } from '../../shared/seo'

describe('forcerRedirectionSitemap', () => {
  it('should turn the module temporary redirect into a 301 to the sitemap index', () => {
    const regles: Record<string, RegleRedirection & Record<string, unknown>> = {
      '/sitemap.xml': { redirect: '/sitemap_index.xml', prerender: false },
      '/autre': { headers: { a: 'b' } },
    }
    forcerRedirectionSitemap(regles)
    expect(regles['/sitemap.xml']).toEqual({
      redirect: { to: ROBOTS_SITEMAP_CHEMIN, statusCode: 301 },
      prerender: false,
    })
    expect(regles['/autre']).toEqual({ headers: { a: 'b' } })
  })

  it('should create no rule when the module is disabled', () => {
    const regles: Record<string, RegleRedirection> = {}
    forcerRedirectionSitemap(regles)
    expect(regles).toEqual({})
  })
})
