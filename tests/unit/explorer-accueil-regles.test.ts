// Accueil d'Explorer : seuils des rangées et rotation des teintes des services sans image (fonctions pures).
import { describe, expect, it } from 'vitest'
import { ACCUEIL_RANGEE_MIN } from '../../shared/dto/explorer'
import { FAISCEAUX_HERO } from '../../app/utils/explorer-hero'
import { SELECTIONS_MIN, TEINTES_SERVICE, nombreVilles, rangeesAccueil, teinteService } from '../../app/utils/explorer-accueil'

const AUCUN = { besoins: 0, realisations: 0, services: 0, lieux: [], selections: 0 }
const ville = { ville: 'douala' }
const pays = { ville: null }

describe('rangeesAccueil : seuil avant d’afficher une rangée', () => {
  it('sans données, aucune rangée', () => {
    expect(rangeesAccueil(AUCUN)).toEqual({ besoins: false, realisations: false, services: false, villes: false, selections: false })
  })

  it(`besoins, réalisations et services : masqués sous ${ACCUEIL_RANGEE_MIN}, affichés à partir de ${ACCUEIL_RANGEE_MIN}`, () => {
    const sous = ACCUEIL_RANGEE_MIN - 1
    expect(rangeesAccueil({ ...AUCUN, besoins: sous, realisations: sous, services: sous })).toMatchObject({ besoins: false, realisations: false, services: false })
    expect(rangeesAccueil({ ...AUCUN, besoins: ACCUEIL_RANGEE_MIN, realisations: ACCUEIL_RANGEE_MIN, services: ACCUEIL_RANGEE_MIN })).toMatchObject({ besoins: true, realisations: true, services: true })
  })

  it(`sélections : au moins ${SELECTIONS_MIN}`, () => {
    expect(rangeesAccueil({ ...AUCUN, selections: SELECTIONS_MIN - 1 }).selections).toBe(false)
    expect(rangeesAccueil({ ...AUCUN, selections: SELECTIONS_MIN }).selections).toBe(true)
  })

  it('villes : on compte les villes, ou les pays tant qu’aucune ville n’a de vitrine', () => {
    expect(nombreVilles([pays, pays, pays, ville])).toBe(1)
    expect(nombreVilles([pays, pays, pays])).toBe(3)
    expect(rangeesAccueil({ ...AUCUN, lieux: [ville, ville, ville] }).villes).toBe(true)
    expect(rangeesAccueil({ ...AUCUN, lieux: [pays, pays, pays, ville] }).villes).toBe(false)
  })
})

describe('teinteService : rotation de couleurs déterministe', () => {
  it('stable : même position, même teinte', () => {
    expect(teinteService(5)).toBe(teinteService(5))
    expect(teinteService(5, 2)).toBe(teinteService(5, 2))
  })

  it('deux cartes voisines n’ont jamais la même teinte, quel que soit le décalage', () => {
    for (const decalage of [0, 1, 3, 7]) {
      for (let i = 0; i < 40; i += 1) expect(teinteService(i, decalage)).not.toBe(teinteService(i + 1, decalage))
    }
  })

  it('panache toutes les teintes de la palette (3 ou 4), et rien d’autre', () => {
    expect(TEINTES_SERVICE.length).toBeGreaterThanOrEqual(3)
    expect(TEINTES_SERVICE.length).toBeLessThanOrEqual(4)
    const vues = new Set(Array.from({ length: TEINTES_SERVICE.length }, (_, i) => teinteService(i)))
    expect(vues.size).toBe(TEINTES_SERVICE.length)
  })
})

describe('faisceaux du hero : toute la largeur', () => {
  it('au moins un faisceau né à gauche, un au centre, un à droite (nœud)', () => {
    expect(FAISCEAUX_HERO.some((f) => f.depart[0] <= 0)).toBe(true)
    expect(FAISCEAUX_HERO.some((f) => f.depart[0] > 0.2 && f.depart[0] < 0.6)).toBe(true)
    expect(FAISCEAUX_HERO.some((f) => f.noeud[0] >= 0.7)).toBe(true)
    expect(FAISCEAUX_HERO.every((f) => f.arrivee[0] >= 1)).toBe(true)
  })
})
