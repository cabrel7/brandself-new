// Une réponse d'erreur ne porte jamais `X-Robots-Tag: index…` ; les pages 200 ne sont pas touchées.
import { describe, expect, it, vi } from 'vitest'

vi.stubGlobal('defineNitroPlugin', (plugin: unknown) => plugin)
const { directiveRobotsErreur } = await import('../../server/plugins/robots-erreurs')

const INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'

describe('directiveRobotsErreur', () => {
  it.each([404, 410, 500, 503, 400])('should force noindex on a %i that carries an index header', (statut) => {
    expect(directiveRobotsErreur(statut, INDEX)).toBe('noindex')
  })

  it('should force noindex on an error without any header', () => {
    expect(directiveRobotsErreur(404, undefined)).toBe('noindex')
  })

  it('should leave an error that is already noindex', () => {
    expect(directiveRobotsErreur(404, 'noindex, nofollow')).toBeNull()
    expect(directiveRobotsErreur(404, ['noindex'])).toBeNull()
  })

  it.each([200, 204, 301, 304])('should never alter a %i response', (statut) => {
    expect(directiveRobotsErreur(statut, INDEX)).toBeNull()
    expect(directiveRobotsErreur(statut, undefined)).toBeNull()
  })
})
