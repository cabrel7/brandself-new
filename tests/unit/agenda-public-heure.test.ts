import { describe, expect, it } from 'vitest'
import { formaterHeureAgenda } from '../../app/composables/usePublicAgenda'

const ESPACE_INSECABLE = ' '
const FUSEAU_DOUALA = 'Africa/Douala'

describe('formaterHeureAgenda', () => {
  it('should join hours and minutes with non-breaking spaces so "8 h 30" never wraps', () => {
    // 07:30 UTC = 8 h 30 à Douala (UTC+1).
    const texte = formaterHeureAgenda('2026-12-02T07:30:00.000Z', FUSEAU_DOUALA)

    expect(texte).toBe(`8${ESPACE_INSECABLE}h${ESPACE_INSECABLE}30`)
    expect(texte).not.toContain(' ')
  })

  it('should omit the minutes on the hour, still with a non-breaking space', () => {
    const texte = formaterHeureAgenda('2026-12-02T14:00:00.000Z', FUSEAU_DOUALA)

    expect(texte).toBe(`15${ESPACE_INSECABLE}h`)
    expect(texte).not.toContain(' ')
  })

  it('should read the same text once whitespace is normalised, as a screen reader or a search would', () => {
    expect(formaterHeureAgenda('2026-12-02T07:05:00.000Z', FUSEAU_DOUALA).replace(/\s+/g, ' ')).toBe('8 h 05')
  })
})
