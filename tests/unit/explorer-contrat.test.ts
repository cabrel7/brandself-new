import { describe, expect, it } from 'vitest'
import {
  EXPLORER_MANQUES,
  EXPLORER_PAGES_MAX,
  EXPLORER_SEUIL_INDEXATION,
  cheminCategorie,
  cheminLieu,
  evaluerExplorable,
  listeIndexable,
  normaliserTerme,
  type SourceExplorable,
} from '../../shared/explorer'
import { isReserved } from '../../shared/reserved'
import {
  schemaAdminCategorie,
  schemaAdminExclusion,
  schemaPageExplorerQuery,
  schemaRechercheExplorerQuery,
  schemaStudioExplorerPut,
} from '../../shared/schemas/explorer'
import { validateUsername } from '../../shared/schemas/username'

const COMPLETE: SourceExplorable = {
  publique: true,
  photo: true,
  prenom: 'Cabrel',
  nom: 'Levis',
  ville: 'Douala',
  paysOuvert: true,
  accroche: 'Développeur web à Douala',
  servicesActifs: 2,
}

describe('normaliserTerme', () => {
  it('retire accents, casse et espaces superflus', () => {
    expect(normaliserTerme('  Yaoundé ')).toBe('yaounde')
    expect(normaliserTerme('DOUALA')).toBe('douala')
    expect(normaliserTerme('Saint   Louis')).toBe('saint louis')
  })
  it('développe les ligatures comme unaccent', () => {
    expect(normaliserTerme('Œuvre')).toBe('oeuvre')
    expect(normaliserTerme('Cæsar')).toBe('caesar')
  })
})

describe('evaluerExplorable', () => {
  it('Given une vitrine complète When évaluée Then éligible sans manque', () => {
    expect(evaluerExplorable(COMPLETE)).toEqual({ eligible: true, manques: [] })
  })
  it.each([
    ['photo', { photo: false }],
    ['accroche', { accroche: '   ' }],
    ['accroche', { accroche: null }],
    ['service', { servicesActifs: 0 }],
    ['lieu', { ville: '' }],
    ['lieu', { paysOuvert: false }],
    ['publication', { publique: false }],
    ['nom', { prenom: ' ', nom: null }],
  ] as const)('Given un manque « %s » When évaluée Then non éligible', (manque, surcharge) => {
    const resultat = evaluerExplorable({ ...COMPLETE, ...surcharge })
    expect(resultat.eligible).toBe(false)
    expect(resultat.manques).toContain(manque)
  })
  it('Given une vitrine sans métier rattaché When évaluée Then éligible : le métier n’est plus requis pour apparaître (règle D2)', () => {
    expect(evaluerExplorable(COMPLETE)).toEqual({ eligible: true, manques: [] })
    expect(evaluerExplorable({ ...COMPLETE, ville: 'Nkongsamba' })).toEqual({ eligible: true, manques: [] })
  })
  it('ne connaît que six manques possibles, dans cet ordre, et plus « metier » (règle D2)', () => {
    expect([...EXPLORER_MANQUES]).toEqual(['publication', 'photo', 'nom', 'lieu', 'accroche', 'service'])
  })
  it('liste tous les manques à la fois, sans note', () => {
    const resultat = evaluerExplorable({ ...COMPLETE, photo: false, servicesActifs: 0, accroche: null })
    expect(resultat.manques).toEqual(['photo', 'accroche', 'service'])
  })
})

describe('listeIndexable', () => {
  it('indexable seulement page 1 et au seuil', () => {
    expect(listeIndexable(EXPLORER_SEUIL_INDEXATION - 1, 1)).toBe(false)
    expect(listeIndexable(EXPLORER_SEUIL_INDEXATION, 1)).toBe(true)
    expect(listeIndexable(50, 2)).toBe(false)
  })
})

describe('chemins', () => {
  it('construit les URL publiques', () => {
    expect(cheminCategorie('sante')).toBe('/explorer/categories/sante')
    expect(cheminLieu('CM')).toBe('/explorer/lieux/cm')
    expect(cheminLieu('cm', 'douala')).toBe('/explorer/lieux/cm/douala')
  })
})

describe('nom réservé', () => {
  it('explorer ne peut pas être un username', () => {
    expect(isReserved('explorer')).toBe(true)
    expect(validateUsername('explorer').success).toBe(false)
  })
})

describe('schémas d’entrée', () => {
  it('recherche : 2 à 80 caractères après rognage', () => {
    expect(schemaRechercheExplorerQuery.safeParse({ q: 'a' }).success).toBe(false)
    expect(schemaRechercheExplorerQuery.safeParse({ q: ' a ' }).success).toBe(false)
    expect(schemaRechercheExplorerQuery.safeParse({ q: 'x'.repeat(81) }).success).toBe(false)
    const ok = schemaRechercheExplorerQuery.safeParse({ q: ' cardio ' })
    expect(ok.success && ok.data).toMatchObject({ q: 'cardio', page: 1 })
  })
  it('recherche : accepte les caractères spéciaux sans les interpréter', () => {
    expect(schemaRechercheExplorerQuery.safeParse({ q: "%_'; --" }).success).toBe(true)
  })
  it('page : de 1 à la page maximale', () => {
    expect(schemaPageExplorerQuery.parse({}).page).toBe(1)
    expect(schemaPageExplorerQuery.safeParse({ page: String(EXPLORER_PAGES_MAX) }).success).toBe(true)
    expect(schemaPageExplorerQuery.safeParse({ page: String(EXPLORER_PAGES_MAX + 1) }).success).toBe(false)
    expect(schemaPageExplorerQuery.safeParse({ page: '0' }).success).toBe(false)
  })
  it('filtres : slug et pays au bon format', () => {
    expect(schemaRechercheExplorerQuery.safeParse({ q: 'abc', categorie: 'Pas Un Slug' }).success).toBe(false)
    expect(schemaRechercheExplorerQuery.safeParse({ q: 'abc', pays: 'CMR' }).success).toBe(false)
    expect(schemaRechercheExplorerQuery.safeParse({ q: 'abc', pays: 'CM' }).success).toBe(true)
  })
  it('studio : interrupteur strict', () => {
    expect(schemaStudioExplorerPut.safeParse({ actif: true }).success).toBe(true)
    expect(schemaStudioExplorerPut.safeParse({ actif: 'oui' }).success).toBe(false)
    expect(schemaStudioExplorerPut.safeParse({ actif: true, explorerExcluLe: null }).success).toBe(false)
  })
  it('administration : motif de 5 à 500 caractères', () => {
    expect(schemaAdminExclusion.safeParse({ motif: 'abcd' }).success).toBe(false)
    expect(schemaAdminExclusion.safeParse({ motif: 'abcde' }).success).toBe(true)
    expect(schemaAdminExclusion.safeParse({ motif: 'x'.repeat(501) }).success).toBe(false)
  })
  it('administration : un domaine n’a pas de parent, un métier en a un', () => {
    const base = { slug: 'sante', libelle: 'Santé', niveau: 1, parentId: null }
    expect(schemaAdminCategorie.safeParse(base).success).toBe(true)
    expect(schemaAdminCategorie.safeParse({ ...base, parentId: 'x' }).success).toBe(false)
    expect(schemaAdminCategorie.safeParse({ ...base, niveau: 3, parentId: null }).success).toBe(false)
    expect(schemaAdminCategorie.safeParse({ ...base, niveau: 4 }).success).toBe(false)
  })
})
