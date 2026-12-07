// Meta description d'un service ou d'une réalisation : début propre du texte, sans étiquette « Catégorie : », coupé sur fin de phrase ou de mot.
import { describe, expect, it } from 'vitest'
import {
  construireDescriptionRealisation,
  construireDescriptionService,
  extraireDebutTexte,
  SEO_DESCRIPTION_EXTRAIT_MAX,
  SEO_DESCRIPTION_MIN,
} from '../../shared/seo'

const V = { nomAffiche: 'M. Gaétan Brunel KAMENI TCHOUATCHEU', metier: 'Développeur', ville: 'LIVRY GARGAN' }

const TEXTE_REEL = [
  'Catégorie : Plateforme SaaS / Gestion commerciale',
  'Conception et développement d’une plateforme de gestion commerciale pour les PME : devis, factures et suivi des clients.',
  '',
  'Un second paragraphe détaille les technologies utilisées, le déploiement et la maintenance de la solution livrée.',
].join('\n')

describe('extraireDebutTexte', () => {
  it('should ignore the leading « Catégorie : » line and keep the text clean', () => {
    const extrait = extraireDebutTexte(TEXTE_REEL)

    expect(extrait).not.toBeNull()
    expect(extrait).not.toMatch(/Cat[ée]gorie/)
    expect(extrait?.startsWith('Conception et développement')).toBe(true)
  })

  it('should cut on a sentence end when it keeps enough text', () => {
    const phrase1 = 'Conception et développement d’une plateforme de gestion commerciale pour les PME.'
    const texte = `${phrase1} Elle couvre les devis, les factures, le suivi des clients, les relances automatiques et les tableaux de bord.`
    const extrait = extraireDebutTexte(texte)

    expect(extrait).toBe(phrase1)
  })

  it('should cut on a word with an ellipsis when no sentence end is available', () => {
    const texte = 'mot '.repeat(80).trim()
    const extrait = extraireDebutTexte(texte) ?? ''

    expect(extrait.length).toBeLessThanOrEqual(SEO_DESCRIPTION_EXTRAIT_MAX)
    expect(extrait.endsWith('mot…')).toBe(true)
  })

  it('should return the text untouched when it fits, and null when empty or only labels', () => {
    expect(extraireDebutTexte('Un texte court.')).toBe('Un texte court.')
    expect(extraireDebutTexte('  \n ')).toBeNull()
    expect(extraireDebutTexte('Catégorie : Seule')).toBeNull()
    expect(extraireDebutTexte(null)).toBeNull()
  })

  it('should keep a « Catégorie » word that is not a leading label', () => {
    expect(extraireDebutTexte('Une catégorie : à part entière, expliquée simplement.')).toBe('Une catégorie : à part entière, expliquée simplement.')
  })
})

describe('descriptions de service et de réalisation', () => {
  it('should never start with « Catégorie : » for a realisation and stay within bounds', () => {
    const description = construireDescriptionRealisation({ titre: 'Gestion commerciale', description: TEXTE_REEL }, V)

    expect(description).not.toMatch(/Cat[ée]gorie/)
    expect(description.length).toBeLessThanOrEqual(SEO_DESCRIPTION_EXTRAIT_MAX)
    expect(description.length).toBeGreaterThanOrEqual(SEO_DESCRIPTION_MIN)
  })

  it('should apply the same cleaning to a service description', () => {
    const description = construireDescriptionService({ titre: 'Conseil', description: TEXTE_REEL }, V)

    expect(description).not.toMatch(/Cat[ée]gorie/)
    expect(description.startsWith('Conception et développement')).toBe(true)
  })

  it('should cut a long text without breaking a word or a sentence in the middle', () => {
    const texte = 'Nous concevons et déployons des plateformes web robustes, évolutives et sécurisées pour les entreprises qui veulent grandir sans friction technique ni dette cachée, avec un accompagnement humain de bout en bout'
    const description = construireDescriptionService({ titre: 'Plateformes', description: texte }, V)

    expect(description.length).toBeLessThanOrEqual(SEO_DESCRIPTION_EXTRAIT_MAX)
    expect(description.endsWith('…')).toBe(true)
    const debut = description.slice(0, -1)
    expect(texte.startsWith(debut)).toBe(true)
    expect(texte.charAt(debut.length)).toBe(' ')
  })

  it('should complete a too short text and normalise the city in the completion', () => {
    const description = construireDescriptionService({ titre: 'Audit', description: 'Audit rapide.' }, V)

    expect(description).toContain('Livry Gargan')
    expect(description).not.toContain('LIVRY')
  })

  it('should fall back to the template without any description', () => {
    expect(construireDescriptionRealisation({ titre: 'Projet', description: null }, V)).toContain('Projet, réalisation de')
  })
})
