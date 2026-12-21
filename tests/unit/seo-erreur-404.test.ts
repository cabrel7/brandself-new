// Une 404 ne dit « vitrine introuvable » que pour une adresse qui a la forme d'une vitrine (/<identifiant>) ;
// toute autre adresse reçoit un titre générique. Les deux restent des 404 noindex (app/error.vue).
import { describe, expect, it } from 'vitest'
import { TITRES_404, natureErreur404 } from '../../shared/seo'

describe('natureErreur404', () => {
  it.each(['/dr-cabrel', '/Dr-Cabrel/', '/dr-cabrel?x=1', '/@dr-cabrel', '/page-inexistante-xyz'])(
    'should treat %s as a vitrine that cannot be found',
    (chemin) => {
      expect(natureErreur404(chemin)).toBe('vitrine')
    },
  )

  it.each([
    '/dr-cabrel/services/inexistant',
    '/dr-cabrel/realisations/zzz',
    '/a/b/c',
    '/admin',
    '/studio/inconnu',
    '/image.png',
    '/ab',
    '/mauvais_nom',
    '/',
    '',
  ])('should treat %s as a page that cannot be found', (chemin) => {
    expect(natureErreur404(chemin)).toBe('page')
  })

  it('should use distinct titles, in the project vocabulary, without brand suffix (added by the title template)', () => {
    expect(TITRES_404.vitrine).toBe('Cette vitrine est introuvable.')
    expect(TITRES_404.page).toBe('Cette page est introuvable.')
    expect(TITRES_404.page).not.toMatch(/jesuis/i)
  })
})
