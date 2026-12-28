// Vitrines de démonstration (préfixe `demo-`) mises en ligne pour la recette : jamais indexées, jamais dans un sitemap.
// Ce fichier couvre les règles pures ; la base, le sitemap et le middleware sont dans tests/integration/demo-noindex.test.ts.
import { describe, expect, it } from 'vitest'
import { construireMetasPage } from '../../app/utils/seo-page'
import type { PageVitrine } from '../../shared/seo'
import type { VitrineSeoSource } from '../../app/utils/seo-page'
import { directiveRobotsPage } from '../../shared/seo'
import { estUsernameDemo, PREFIXE_USERNAME_DEMO } from '../../shared/demo'

const PAGES: readonly PageVitrine[] = ['accueil', 'services', 'service', 'realisations', 'realisation', 'agenda', 'contact', 'lien-bio']

function vitrine(username: string): VitrineSeoSource {
  return {
    username,
    nomAffiche: 'Awa Ndour',
    prenom: 'Awa',
    nom: 'Ndour',
    titre: null,
    metier: 'Photographe',
    ville: 'Dakar',
    pays: 'SN',
    paysLibelle: 'Sénégal',
    accroche: 'Photographe à Dakar, portraits et mariages.',
    photo: { url: '/medias/abc/1600.webp' },
    seo: { titre: 'Awa Ndour — Photographe à Dakar', description: 'Photographe à Dakar, portraits et mariages.', image: null },
  }
}

describe('estUsernameDemo', () => {
  it('should flag a username that starts with the demo prefix', () => {
    expect(PREFIXE_USERNAME_DEMO).toBe('demo-')
    expect(estUsernameDemo('demo-awa-ndour')).toBe(true)
  })

  it('should ignore the case, because a username is compared after normalisation', () => {
    expect(estUsernameDemo('Demo-Awa')).toBe(true)
  })

  it.each(['demo', 'demonstration', 'mon-demo-awa', 'demos-awa', 'cabrel-levis', ''])('should not flag %j', (username) => {
    expect(estUsernameDemo(username)).toBe(false)
  })
})

describe('directiveRobotsPage avec le nom d’utilisateur', () => {
  it.each(PAGES)('should forbid indexing and link following on the %s page of a demo vitrine', (page) => {
    expect(directiveRobotsPage(page, 'demo-awa-ndour')).toBe('noindex, nofollow')
  })

  it('should keep the existing directives for a real vitrine', () => {
    expect(directiveRobotsPage('accueil', 'cabrel-levis')).toBeNull()
    expect(directiveRobotsPage('agenda', 'cabrel-levis')).toBe('noindex, follow')
    expect(directiveRobotsPage('lien-bio', 'cabrel-levis')).toBe('noindex, follow')
  })

  it('should keep the existing directives when no username is given', () => {
    expect(directiveRobotsPage('accueil')).toBeNull()
    expect(directiveRobotsPage('contact')).toBe('noindex, follow')
  })
})

describe('construireMetasPage pour une vitrine de démonstration', () => {
  it.each([
    ['accueil', '/demo-awa-ndour'],
    ['services', '/demo-awa-ndour/services'],
    ['realisations', '/demo-awa-ndour/realisations'],
    ['lien-bio', '/@demo-awa-ndour'],
  ] as const)('should put noindex, nofollow on %s', (page, chemin) => {
    const metas = construireMetasPage({ siteUrl: 'https://jesuis.pro', vitrine: vitrine('demo-awa-ndour'), page, chemin })
    expect(metas.robots).toBe('noindex, nofollow')
  })

  it('should leave the home page of a real vitrine indexable', () => {
    const metas = construireMetasPage({ siteUrl: 'https://jesuis.pro', vitrine: vitrine('awa-ndour'), page: 'accueil', chemin: '/awa-ndour' })
    expect(metas.robots).toBeNull()
  })
})
