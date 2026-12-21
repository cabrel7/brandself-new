import { describe, expect, it } from 'vitest'
import { libellesMoyensDistincts } from '../../app/utils/tarifs'

// Constat de la revue UX : /tarifs affichait « MTN MoMo ou Orange Money ou MTN MoMo ou Orange Money ou … » parce que l'offre
// contient une entrée par opérateur ET par pays.

describe('libellesMoyensDistincts', () => {
  it('should list each payment method once, in first-seen order', () => {
    const moyens = [
      { libelle: 'MTN MoMo' }, { libelle: 'Orange Money' },
      { libelle: 'MTN MoMo' }, { libelle: 'Orange Money' },
      { libelle: 'Airtel Money' }, { libelle: 'Moov Money' }, { libelle: 'MTN MoMo' },
    ]

    expect(libellesMoyensDistincts(moyens)).toEqual(['MTN MoMo', 'Orange Money', 'Airtel Money', 'Moov Money'])
  })

  it('should return an empty list when there is no method', () => {
    expect(libellesMoyensDistincts([])).toEqual([])
  })

  it('should ignore blank labels and surrounding spaces', () => {
    expect(libellesMoyensDistincts([{ libelle: ' MTN MoMo ' }, { libelle: 'MTN MoMo' }, { libelle: '  ' }])).toEqual(['MTN MoMo'])
  })
})
