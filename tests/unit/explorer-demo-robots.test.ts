// Explorer et vitrines de démonstration : le module robots écrase un en-tête posé par un middleware (constaté en production : `index, follow`
// malgré le middleware). La directive doit donc venir de la page elle-même, comme celle des vitrines `demo-…` : fonction pure, testée ici.
import { describe, expect, it } from 'vitest'
import { construireMetasExplorer, directiveRobotsExplorer } from '../../app/utils/explorer-seo'
import type { ParamsMetasExplorer, TypePageExplorer } from '../../app/utils/explorer-seo'

const TYPES: readonly TypePageExplorer[] = ['accueil', 'categorie', 'pays', 'ville', 'recherche', 'professionnels', 'services', 'realisations', 'domaines']

function params(type: TypePageExplorer, patch: Partial<ParamsMetasExplorer> = {}): ParamsMetasExplorer {
  return { siteUrl: 'https://jesuis.pro', chemin: '/explorer', type, libelle: 'Cardiologue', description: null, total: 12, page: 1, indexable: true, ...patch }
}

describe('directiveRobotsExplorer avec des vitrines de démonstration', () => {
  it.each(TYPES)('should forbid indexing and link following on the %s page', (type) => {
    expect(directiveRobotsExplorer({ type, page: 1, indexable: true, demo: true })).toBe('noindex, nofollow')
  })

  it('should forbid indexing even on a page that would have been indexable, on the second page, and on a thin page', () => {
    expect(directiveRobotsExplorer({ type: 'categorie', page: 2, indexable: true, demo: true })).toBe('noindex, nofollow')
    expect(directiveRobotsExplorer({ type: 'categorie', page: 1, indexable: false, demo: true })).toBe('noindex, nofollow')
  })

  it.each([false, undefined])('should keep the existing directives when demo is %s', (demo) => {
    expect(directiveRobotsExplorer({ type: 'accueil', page: 1, indexable: true, demo })).toBeNull()
    expect(directiveRobotsExplorer({ type: 'recherche', page: 1, indexable: true, demo })).toBe('noindex, follow')
    expect(directiveRobotsExplorer({ type: 'categorie', page: 2, indexable: true, demo })).toBe('noindex, follow')
    expect(directiveRobotsExplorer({ type: 'categorie', page: 1, indexable: false, demo })).toBe('noindex, follow')
  })
})

describe('construireMetasExplorer avec des vitrines de démonstration', () => {
  it.each(TYPES)('should put noindex, nofollow in the metas of the %s page', (type) => {
    expect(construireMetasExplorer(params(type, { demo: true })).robots).toBe('noindex, nofollow')
  })

  it('should leave an indexable page indexable without demo vitrines', () => {
    expect(construireMetasExplorer(params('categorie')).robots).toBeNull()
  })
})
