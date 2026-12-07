import { describe, expect, it } from 'vitest'
import { SITE_DESCRIPTION } from '../../shared/seo'

// La description de l'accueil sert aussi de description sociale et d'introduction de llms.txt :
// longueur utile pour un extrait (120–155), sans promesse de paiement en ligne.
const LONGUEUR_MIN = 120
const LONGUEUR_MAX = 155

describe('SITE_DESCRIPTION', () => {
  it('tient dans la fenêtre d’un extrait', () => {
    expect(SITE_DESCRIPTION.length).toBeGreaterThanOrEqual(LONGUEUR_MIN)
    expect(SITE_DESCRIPTION.length).toBeLessThanOrEqual(LONGUEUR_MAX)
  })

  it('ne promet ni paiement en ligne ni chiffre', () => {
    expect(SITE_DESCRIPTION).not.toMatch(/paiement|mobile money|illimit|\d/i)
  })
})
