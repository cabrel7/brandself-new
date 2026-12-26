// Accueil d'Explorer : seuils des rangées, composition des lieux et recherches proposées (fonctions pures).
import { describe, expect, it } from 'vitest'
import { ACCUEIL_RANGEE_MIN } from '../../shared/dto/explorer'
import { FAISCEAUX_HERO } from '../../app/utils/explorer-hero'
import { RECHERCHES_FREQUENTES_MAX, SELECTIONS_MIN, VILLES_EN_GRAND_MAX, composerVilles, prenomDe, rangeesAccueil, recherchesFrequentes } from '../../app/utils/explorer-accueil'

const AUCUN = { besoins: 0, realisations: 0, services: 0, lieux: 0, selections: 0 }
const lieuVille = (pays: string, slug: string, libelle: string, nombre: number) => ({ pays, ville: slug, slug, libelle, nombre })
const lieuPays = (pays: string, libelle: string, nombre: number) => ({ pays, ville: null, slug: pays.toLowerCase(), libelle, nombre })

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

  it('villes : affichées dès qu’un lieu est ouvert, même sans vitrine', () => {
    expect(rangeesAccueil({ ...AUCUN, lieux: 1 }).villes).toBe(true)
  })
})

describe('composerVilles : « Près de chez vous »', () => {
  const LIEUX = [
    lieuPays('CM', 'Cameroun', 9), lieuPays('TG', 'Togo', 0),
    ...Array.from({ length: VILLES_EN_GRAND_MAX + 1 }, (_, i) => lieuVille('CM', `v${i}`, `Ville ${i}`, 9 - i)),
    lieuVille('CM', 'kribi', 'Kribi', 0), lieuVille('TG', 'lome', 'Lomé', 0),
  ]
  it('en grand : seulement les villes qui ont des vitrines, les plus fournies, en nombre borné', () => {
    const { grandes } = composerVilles(LIEUX)
    expect(grandes).toHaveLength(VILLES_EN_GRAND_MAX)
    expect(grandes[0]).toEqual({ cle: 'CM-v0', nom: 'Ville 0', href: '/explorer/lieux/cm/v0', nombre: 9 })
    expect(composerVilles([lieuPays('TG', 'Togo', 0), lieuVille('TG', 'lome', 'Lomé', 0)]).grandes).toEqual([])
  })
  it('chaque pays garde TOUTES ses villes, celles à 0 comprises', () => {
    const { pays } = composerVilles(LIEUX)
    expect(pays.map((p) => p.nom)).toEqual(['Cameroun', 'Togo'])
    expect(pays[0]?.villes).toHaveLength(VILLES_EN_GRAND_MAX + 2)
    expect(pays[1]?.villes.map((v) => v.href)).toEqual(['/explorer/lieux/tg/lome'])
  })
})

describe('recherchesFrequentes : jamais une impasse', () => {
  const LIEUX = [lieuPays('CM', 'Cameroun', 2), lieuVille('CM', 'douala', 'Douala', 2), lieuVille('CM', 'kribi', 'Kribi', 0)]
  it('sans vitrine, aucune proposition', () => {
    expect(recherchesFrequentes([], LIEUX)).toEqual([])
  })
  it('un métier et une ville réels, un seul par métier, les plus courts d’abord, la dernière sans ville', () => {
    const vitrines = [
      { metier: 'Avocate d’affaires', ville: 'Douala' }, { metier: 'Photographe', ville: 'Douala' }, { metier: 'photographe', ville: 'Douala' },
      { metier: 'Styliste', ville: 'Kribi' }, { metier: 'Notaire', ville: 'Douala' },
    ]
    const proposees = recherchesFrequentes(vitrines, LIEUX)
    expect(proposees).toHaveLength(RECHERCHES_FREQUENTES_MAX)
    expect(proposees).toEqual([
      { libelle: 'photographe à Douala', href: '/explorer/recherche?q=photographe&pays=cm&ville=douala' },
      // Kribi n'a aucune vitrine reconnue : la ville n'est pas proposée.
      { libelle: 'styliste', href: '/explorer/recherche?q=styliste' },
      { libelle: 'notaire', href: '/explorer/recherche?q=notaire' },
    ])
  })
})

describe('prenomDe', () => {
  it('ignore la civilité', () => {
    expect(prenomDe('Dr Christelle Abena')).toBe('Christelle')
    expect(prenomDe('Yannick Ebongue')).toBe('Yannick')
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
