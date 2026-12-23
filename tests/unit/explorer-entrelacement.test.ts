import { describe, expect, it } from 'vitest'
import { entrelacerParVitrine } from '../../server/services/explorer/entrelacement'

const el = (v: string, n: number) => ({ vitrine: { username: v }, id: `${v}${n}` })
const ids = (liste: Array<{ id: string }>) => liste.map((e) => e.id)

describe('entrelacerParVitrine', () => {
  it('should answer an empty list for an empty input', () => {
    expect(entrelacerParVitrine([], 2, 12)).toEqual([])
  })

  it('should cap a single vitrine at parVitrine, keeping the input order', () => {
    const liste = [el('a', 1), el('a', 2), el('a', 3), el('a', 4)]
    expect(ids(entrelacerParVitrine(liste, 2, 12))).toEqual(['a1', 'a2'])
  })

  it('should alternate two unbalanced vitrines (5 and 1) and let the rest of the big one follow once the other is out', () => {
    const liste = [el('a', 1), el('a', 2), el('a', 3), el('a', 4), el('a', 5), el('b', 1)]
    expect(ids(entrelacerParVitrine(liste, 2, 12))).toEqual(['a1', 'b1', 'a2'])
  })

  it('should take 2 of each of 4 vitrines holding 3 each, one per vitrine per turn', () => {
    const liste = ['a', 'b', 'c', 'd'].flatMap((v) => [el(v, 1), el(v, 2), el(v, 3)])
    expect(ids(entrelacerParVitrine(liste, 2, 12))).toEqual(['a1', 'b1', 'c1', 'd1', 'a2', 'b2', 'c2', 'd2'])
  })

  it('should never chain two elements of a same vitrine while another one is available', () => {
    const liste = [el('a', 1), el('a', 2), el('b', 1), el('b', 2), el('c', 1)]
    const sortie = entrelacerParVitrine(liste, 2, 12)
    expect(sortie).toHaveLength(5)
    for (let i = 1; i < sortie.length; i++) expect(sortie[i]?.vitrine.username).not.toBe(sortie[i - 1]?.vitrine.username)
  })

  it('should stop at the total', () => {
    const liste = ['a', 'b', 'c', 'd'].flatMap((v) => [el(v, 1), el(v, 2)])
    expect(ids(entrelacerParVitrine(liste, 2, 5))).toEqual(['a1', 'b1', 'c1', 'd1', 'a2'])
  })
})
