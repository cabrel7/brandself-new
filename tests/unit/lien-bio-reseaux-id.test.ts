import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const SOURCE = readFileSync('app/components/vitrine/LienBioReseaux.vue', 'utf8')

describe('LienBioReseaux : identifiant du titre', () => {
  it('should not use a static id: the landing renders this component several times on one page (audit duplicate-id-aria)', () => {
    expect(SOURCE).not.toMatch(/\sid="lien-bio-reseaux"/)
    expect(SOURCE).not.toMatch(/aria-labelledby="lien-bio-reseaux"/)
  })

  it('should derive a per-instance id with useId and use it for both the title and its label reference', () => {
    expect(SOURCE).toMatch(/useId\(\)/)
    expect(SOURCE).toMatch(/:aria-labelledby="idTitre"/)
    expect(SOURCE).toMatch(/:id="idTitre"/)
  })
})
