// `<title>` final d'une page de vitrine : le service est prioritaire, jamais coupé au milieu d'un mot, borné à 60 caractères.
// `useSeoVitrine` pose `titleTemplate: '%s'` : le titre construit EST le `<title>` rendu (aucun suffixe de marque).
import { describe, expect, it } from 'vitest'
import {
  casseVille,
  construireTitreAgenda,
  construireTitreContact,
  construireTitreListeRealisations,
  construireTitreListeServices,
  construireTitreRealisation,
  construireTitreService,
  SEO_TITRE_PAGE_MAX,
  SEO_TITRE_SERVICE_MAX,
} from '../../shared/seo'

const DR = { nomAffiche: 'Dr Cabrel Nguesso', ville: 'Douala' }
const TITRE_LONG = 'Consultation de cardiologie interventionnelle avec bilan complet et suivi à distance'

const GAETAN = { nomAffiche: 'M. Gaétan Brunel KAMENI TCHOUATCHEU', prenom: 'Gaétan', ville: 'Douala' }
const CABREL = { nomAffiche: 'M. Cabrel levis Kuebove', prenom: 'Cabrel', ville: 'Douala' }

// Services réels de la production (titres complets, ≤ 45 caractères : doivent rester entiers).
const SERVICES_REELS = [
  'Entretien de sols et surfaces professionnels',
  'Suivi médical et accompagnement du patient',
  'Conseil et accompagnement en transformation',
  'Conception et déploiement de plateformes web',
]

/** Aucun mot coupé : le titre est une suite de mots entiers du texte d'origine, éventuellement suivie d'une ellipse. */
function estCoupePropre(original: string, extrait: string): void {
  if (!extrait.endsWith('…')) {
    expect(extrait).toBe(original)
    return
  }
  const debut = extrait.slice(0, -1)
  expect(original.startsWith(debut)).toBe(true)
  expect(original.charAt(debut.length)).toBe(' ')
}

describe('construireTitreService', () => {
  it('should keep the full title when it fits', () => {
    expect(construireTitreService('Consultation de cardiologie', DR)).toBe('Consultation de cardiologie — Dr Cabrel Nguesso — Douala')
  })

  it('should drop the city first when the full title is too long', () => {
    const titre = construireTitreService('Consultation de cardiologie avancée', DR)

    expect(titre).toBe('Consultation de cardiologie avancée — Dr Cabrel Nguesso')
    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
  })

  it('should keep the service whole and shorten the author when the long name does not fit', () => {
    const service = 'Conception de plateformes web sur mesure'
    const titre = construireTitreService(service, GAETAN)

    expect(titre).toBe(`${service} — Gaétan`)
    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
  })

  it('should never cut the service title when it fits alone, even if the author must go', () => {
    const service = 'Accompagnement personnalisé en gestion de projet'
    const titre = construireTitreService(service, { nomAffiche: 'Docteur Ngoumou-Mbarga Essomba Charles Henri', ville: 'Douala' })

    expect(service.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
    expect(titre.startsWith(service)).toBe(true)
    expect(titre).not.toContain('…')
    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
  })

  it('should keep a service of 60 characters alone, without author', () => {
    const service = 'Accompagnement des entreprises dans leur transformation 123'
    expect(service).toHaveLength(59)
    expect(construireTitreService(`${service}4`, GAETAN)).toBe(`${service}4`)
  })

  it('should cut a service longer than the bound on a word with an ellipsis, with no author', () => {
    const titre = construireTitreService(TITRE_LONG, DR)

    expect(TITRE_LONG.length).toBeGreaterThan(SEO_TITRE_SERVICE_MAX)
    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
    expect(titre).not.toContain(' — ')
    estCoupePropre(TITRE_LONG, titre)
    expect(titre.endsWith('…')).toBe(true)
  })

  it('should bound an 87-character service title', () => {
    const titre87 = 'Consultation de cardiologie interventionnelle avec bilan complet et suivi à distance 24'.slice(0, 87)
    expect(titre87).toHaveLength(87)

    const titre = construireTitreService(titre87, DR)
    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
    estCoupePropre(titre87, titre)
  })

  it('should handle a missing city and a single very long word', () => {
    expect(construireTitreService('Bilan', { nomAffiche: 'Dr X', ville: '' })).toBe('Bilan — Dr X')
    expect(construireTitreService('X'.repeat(90), { nomAffiche: 'Dr X', ville: '' }).length).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
  })

  it.each(SERVICES_REELS.flatMap((service) => [[service, GAETAN], [service, CABREL]] as const))(
    'real service "%s" : final title within 60, whole service, no mid-word cut',
    (service, vitrine) => {
      expect(service.length).toBeLessThanOrEqual(45)

      const titre = construireTitreService(service, vitrine)

      expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_PAGE_MAX)
      expect(titre.startsWith(service)).toBe(true)
      expect(titre).not.toContain('…')
    },
  )

  it('should never exceed the bound nor cut a word whatever the lengths of the title and of the name', () => {
    const mots = 'mot '.repeat(40).trim()
    for (const longueur of [10, 30, 45, 60, 87, 140]) {
      for (const nom of ['Dr X', 'Dr Cabrel Nguesso', 'M. Gaétan Brunel KAMENI TCHOUATCHEU', 'N'.repeat(55)]) {
        const service = mots.slice(0, longueur).trim()
        const titre = construireTitreService(service, { nomAffiche: nom, ville: 'Douala' })
        expect(titre.length, `titre ${longueur} / nom ${nom.length}`).toBeLessThanOrEqual(SEO_TITRE_SERVICE_MAX)
        const [tete = ''] = titre.split(' — ')
        if (service.length <= SEO_TITRE_SERVICE_MAX) expect(tete).toBe(service)
        else estCoupePropre(service, tete)
      }
    }
  })

  it('should normalise an all-caps city', () => {
    expect(construireTitreService('Coaching', { nomAffiche: 'Menga Wanda Dylan', ville: 'LIVRY GARGAN' })).toBe('Coaching — Menga Wanda Dylan — Livry Gargan')
  })
})

describe('autres titres de page de vitrine', () => {
  const MENGA = { nomAffiche: 'Menga Wanda Dylan', prenom: 'Menga', metier: 'Coach en développement personnel', ville: 'LIVRY GARGAN' }

  it('should bound the list, agenda and contact titles to 60 characters and normalise the city', () => {
    for (const construire of [construireTitreListeServices, construireTitreListeRealisations, construireTitreAgenda, construireTitreContact]) {
      for (const vitrine of [MENGA, { ...GAETAN, metier: 'Consultant en organisation et transformation numérique' }, { ...DR, metier: 'Cardiologue' }]) {
        const titre = construire(vitrine)
        expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_PAGE_MAX)
        expect(titre).not.toContain('LIVRY')
      }
    }
  })

  it('should keep the full list title when it fits, with the city in proper case', () => {
    expect(construireTitreListeServices({ ...MENGA, metier: 'Coach' })).toBe('Services — Menga Wanda Dylan, Coach à Livry Gargan')
    expect(construireTitreListeServices({ ...DR, metier: 'Cardiologue' })).toBe('Services — Dr Cabrel Nguesso, Cardiologue à Douala')
  })

  it('should drop the city, then the trade, then shorten the name when the list title is too long', () => {
    expect(construireTitreListeServices({ ...MENGA, metier: 'Coach en développement' })).toBe('Services — Menga Wanda Dylan, Coach en développement')
    expect(construireTitreListeServices({ ...MENGA, metier: 'Coach en développement personnel et professionnel' })).toBe('Services — Menga Wanda Dylan')
    expect(construireTitreAgenda({ ...GAETAN, metier: 'Consultant en organisation et transformation numérique' })).toBe('Agenda — M. Gaétan Brunel KAMENI TCHOUATCHEU')
  })

  it('should bound a realisation title: realisation first, author shortened', () => {
    const realisation = 'Plateforme SaaS de gestion commerciale pour PME'
    const titre = construireTitreRealisation(realisation, GAETAN)

    expect(titre).toBe(`${realisation} — Gaétan`)
    expect(titre.length).toBeLessThanOrEqual(SEO_TITRE_PAGE_MAX)
    expect(construireTitreRealisation('Unité de cathétérisme', DR)).toBe('Unité de cathétérisme — Dr Cabrel Nguesso')
  })
})

describe('casseVille', () => {
  it('should convert an all-caps city to proper case, keeping particles in lower case', () => {
    expect(casseVille('LIVRY GARGAN')).toBe('Livry Gargan')
    expect(casseVille('SAINT-DENIS')).toBe('Saint-Denis')
    expect(casseVille('BOURG-LA-REINE')).toBe('Bourg-la-Reine')
    expect(casseVille('L’HAŸ-LES-ROSES')).toBe('L’Haÿ-les-Roses')
  })

  it('should keep a mixed-case city untouched', () => {
    expect(casseVille('Douala')).toBe('Douala')
    expect(casseVille('Yaoundé')).toBe('Yaoundé')
    expect(casseVille('Aix-en-Provence')).toBe('Aix-en-Provence')
  })
})
