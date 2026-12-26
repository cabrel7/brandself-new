// Explorer : comparaison des métiers (féminin, pluriel, ponctuation) et entrées des filtres. Fonctions pures.
import { describe, expect, it } from 'vitest'
import { racineTerme } from '../../shared/explorer-termes'
import {
  schemaProfessionnelsExplorerQuery, schemaRealisationsExplorerQuery, schemaRechercheExplorerQuery, schemaServicesExplorerQuery,
} from '../../shared/schemas/explorer'

describe('racineTerme', () => {
  it.each([
    ['Coiffeuse', 'coiffeur'], ['coiffeuses', 'coiffeur'], ['Traductrice', 'traducteur'], ['Couturière', 'couturier'], ['électricienne', 'electricien'],
    ['Avocate', 'avocat'], ['Consultante', 'consultant'], ['Photographes', 'photographe'],
  ])('Given « %s » Then « %s »', (saisie, attendu) => {
    expect(racineTerme(saisie)).toBe(attendu)
    expect(racineTerme(attendu)).toBe(attendu)
  })
  it('ignore la ponctuation et les espaces, mais ne confond pas deux métiers', () => {
    expect(racineTerme('  Expert-comptable, (Douala) ')).toBe('expert comptable douala')
    expect(racineTerme('Barbier')).not.toBe(racineTerme('Coiffeuse'))
    expect(racineTerme('%%')).toBe('')
  })
})

describe('filtres des listes', () => {
  it.each([
    ['services', schemaServicesExplorerQuery], ['professionnels', schemaProfessionnelsExplorerQuery], ['réalisations', schemaRealisationsExplorerQuery],
  ])('%s : domaine, pays et ville au bon format, page par défaut 1', (_nom, schema) => {
    expect(schema.parse({ domaine: 'sante', pays: 'CM', ville: 'douala' })).toMatchObject({ domaine: 'sante', pays: 'cm', ville: 'douala', page: 1 })
    for (const faux of [{ domaine: 'Pas Un Slug' }, { pays: 'cmr' }, { ville: 'a b' }, { page: '0' }]) expect(schema.safeParse(faux).success).toBe(false)
  })
  it('professionnels : `q` de 2 à 80 caractères après rognage ; recherche : `lieu` ne connaît que « partout »', () => {
    expect(schemaProfessionnelsExplorerQuery.parse({ q: ' ab ' })).toMatchObject({ q: 'ab' })
    expect(schemaProfessionnelsExplorerQuery.safeParse({ q: ' a ' }).success).toBe(false)
    expect(schemaRechercheExplorerQuery.parse({ q: 'avocat', lieu: 'partout' })).toMatchObject({ lieu: 'partout' })
    expect(schemaRechercheExplorerQuery.safeParse({ q: 'avocat', lieu: 'ici' }).success).toBe(false)
  })
})
