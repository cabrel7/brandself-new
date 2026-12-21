import { expect, test } from '@playwright/test'
import { ROBOTS_SITEMAP_CHEMIN, TITRES_404 } from '../../shared/seo'

const HTTP_OK = 200
const HTTP_NOT_FOUND = 404
const HTTP_MOVED_PERMANENTLY = 301

// Les 404 (adresse inconnue, vitrine absente) sont rendues par Nuxt : l'en-tête X-Robots-Tag doit être noindex (jamais
// « index »), comme la balise du HTML ; la landing indexable ne change pas. Vérifié sur le build de production.
test.describe('erreurs et redirection du plan de site', () => {
  for (const [nature, chemin] of [['page', '/a/b/c-inexistante'], ['vitrine', '/vitrine-inexistante-xyz']] as const) {
    test(`404 ${nature} : noindex en en-tête et en balise, titre dédié`, async ({ page }) => {
      const reponse = await page.goto(chemin)
      expect(reponse?.status()).toBe(HTTP_NOT_FOUND)
      const enTete = reponse?.headers()['x-robots-tag'] ?? ''
      expect(enTete).toContain('noindex')
      expect(enTete).not.toMatch(/\bindex,/)
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITRES_404[nature])
    })
  }

  test('la landing garde son en-tête indexable', async ({ request }) => {
    const reponse = await request.get('/')
    expect(reponse.status()).toBe(HTTP_OK)
    expect(reponse.headers()['x-robots-tag'] ?? '').not.toContain('noindex')
  })

  test('/sitemap.xml redirige en 301 vers l’index', async ({ request }) => {
    const reponse = await request.get('/sitemap.xml', { maxRedirects: 0 })
    expect(reponse.status()).toBe(HTTP_MOVED_PERMANENTLY)
    expect(new URL(reponse.headers()['location'] ?? '', 'http://x').pathname).toBe(ROBOTS_SITEMAP_CHEMIN)
  })
})
