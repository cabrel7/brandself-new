// `<title>` d'un service : borné, coupé proprement, sans toucher au titre affiché dans la page.
import { describe, expect, it } from 'vitest'
import { construireTitreService, SEO_TITRE_SERVICE_MAX } from '../../shared/seo'

const DR = { nomAffiche: 'Dr Cabrel Nguesso', ville: 'Douala' }
const TITRE_LONG = 'Consultation de cardiologie interventionnelle avec bilan complet et suivi à distance'

describe('construireTitreService', () => {
  it('should keep the full title when it fits', () => {
    expect(construireTitreService('Consultation de cardiologie', DR)).toBe('Consultation de cardiologie — Dr Cabrel Nguesso — Douala')
  })

  it('should drop the city first when the full title is too long', () => {
    const titre = construireTitreService('Consultation de cardiologie avancée', DR)

    expect(titre).toBe('Consultation de cardiologie avancée — Dr Cabrel Nguesso')
    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
  })

  it('should cut the service title on a word with an ellipsis and keep the professional name whole', () => {
    const titre = construireTitreService(TITRE_LONG, DR)

    expect(TITRE_LONG.length).toBeGreaterThan(SEO_TITRE_SERVICE_MAX)
    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
    expect(titre.endsWith(' — Dr Cabrel Nguesso')).toBe(true)
    const [coupe = ''] = titre.split(' — ')
    expect(coupe.endsWith('…')).toBe(true)
    expect(TITRE_LONG.startsWith(coupe.slice(0, -1))).toBe(true)
    // La coupe tombe sur une fin de mot : le caractère suivant du titre complet est une espace.
    expect(TITRE_LONG.charAt(coupe.length - 1)).toBe(' ')
  })

  it('should bound an 87-character service title', () => {
    const titre87 = 'Consultation de cardiologie interventionnelle avec bilan complet et suivi à distance 24'.slice(0, 87)
    expect(titre87).toHaveLength(87)

    expect(construireTitreService(titre87, DR).length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
  })

  it('should fall back to the cut service title alone when the name leaves no room', () => {
    const titre = construireTitreService(TITRE_LONG, { nomAffiche: 'Docteur Cabrel Nguesso Ngoumou-Mbarga Essomba', ville: 'Douala' })

    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
    expect(titre.endsWith('…')).toBe(true)
    expect(titre).not.toContain('Ngoumou')
  })

  it('should handle a missing city and a single very long word', () => {
    expect(construireTitreService('Bilan', { nomAffiche: 'Dr X', ville: '' })).toBe('Bilan — Dr X')
    expect(construireTitreService('X'.repeat(90), { nomAffiche: 'Dr X', ville: '' }).length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
  })

  it('should never exceed the bound whatever the lengths of the title and of the name', () => {
    for (const longueur of [10, 30, 45, 60, 87, 140]) {
      for (const nom of ['Dr X', 'Dr Cabrel Nguesso', 'N'.repeat(55)]) {
        const titre = construireTitreService('mot '.repeat(40).slice(0, longueur).trim(), { nomAffiche: nom, ville: 'Douala' })
        expect(titre.length, `titre ${longueur} / nom ${nom.length}`).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
      }
    }
  })
})
