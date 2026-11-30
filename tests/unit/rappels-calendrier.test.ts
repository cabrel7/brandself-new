// R1 Lot 0 : contrats partagés du calendrier des rappels (CA-R01 à CA-R04, docs/specs/R1-rappels-grace.md §5).
import { describe, expect, it } from 'vitest'
import { ADMIN_VERSION_TYPES, VERSION_CATEGORIE_PAR_TYPE } from '../../shared/admin'
import { TRANSACTIONAL_EMAIL_TYPES } from '../../shared/jobs'
import { ABONNEMENT_RAPPELS_JOURS } from '../../shared/plans'
import {
  CONSTAT_ABONNEMENT_EMAIL_TYPE,
  RAPPEL_GRACE_EMAIL_TYPE,
  RAPPELS_DEFAUT,
  RAPPELS_ECART_MIN_JOURS,
  RAPPELS_JOURS_MAX,
  paliersGraceEffectifs,
} from '../../shared/rappels-abonnement'
import type { ConfigRappels } from '../../shared/rappels-abonnement'
import { schemaCreerVersionRappels, schemaValeursRappels, schemasCreationVersion } from '../../shared/schemas/admin-versions'

const CONFIG: readonly number[] = [1, 4]

describe('CA-R01 : paliersGraceEffectifs, table d’exemples (configuration [1, 4])', () => {
  it.each([
    [0, []],
    [1, []], // G = 1 : J0 la veille, e-mail de fin le lendemain du dernier jour : aucun rappel de grâce (trois jours d'affilée sinon)
    [2, [2]],
    [3, [1, 3]],
    [4, [1, 4]],
    [5, [1, 5]],
    [7, [1, 4, 7]],
    [10, [1, 4, 10]],
  ])('should compute the grace steps for a %i-day grace', (grace, attendu) => {
    expect(paliersGraceEffectifs(CONFIG, grace)).toEqual(attendu)
  })

  it('should not mutate the configuration it receives', () => {
    const copie = [1, 4]
    paliersGraceEffectifs(copie, 10)
    expect(copie).toEqual([1, 4])
  })

  it('should return no step for an invalid grace length', () => {
    expect(paliersGraceEffectifs(CONFIG, -1)).toEqual([])
    expect(paliersGraceEffectifs(CONFIG, 2.5)).toEqual([])
  })
})

describe('CA-R02 : propriété de paliersGraceEffectifs pour tout G de 0 à 30', () => {
  const configurations: number[][] = [[], [1], [1, 4], [2, 5, 9], [1, 3, 5, 7, 9], [10, 20, 30]]

  it.each(configurations)('should keep steps strictly increasing, within G, spaced by 2 and ending on G for %j', (...config) => {
    for (let g = 0; g <= RAPPELS_JOURS_MAX; g++) {
      const paliers = paliersGraceEffectifs(config, g)
      for (let i = 1; i < paliers.length; i++) {
        expect(paliers[i]! - paliers[i - 1]!, `G=${g}`).toBeGreaterThanOrEqual(RAPPELS_ECART_MIN_JOURS)
      }
      for (const n of paliers) {
        expect(n, `G=${g}`).toBeGreaterThanOrEqual(1)
        expect(n, `G=${g}`).toBeLessThanOrEqual(g)
      }
      // Contient G (dernier jour) pour G >= 2 ; aucun palier pour G = 0 et G = 1.
      if (g >= 2) expect(paliers.at(-1), `G=${g}`).toBe(g)
      else expect(paliers, `G=${g}`).toEqual([])
      expect(new Set(paliers).size, `G=${g}`).toBe(paliers.length)
    }
  })
})

describe('contrats partagés R1', () => {
  it('should build the default calendar from the existing J-n constant', () => {
    expect(RAPPELS_DEFAUT).toEqual({ avantEcheanceJours: [7, 3, 0], graceApresJours: [1, 4] })
    expect(RAPPELS_DEFAUT.avantEcheanceJours).toEqual([...ABONNEMENT_RAPPELS_JOURS])
    expect(schemaValeursRappels.safeParse(RAPPELS_DEFAUT).success).toBe(true)
  })

  it('should register the two e-mail types once in the transactional list, without a literal duplicate', () => {
    expect(TRANSACTIONAL_EMAIL_TYPES).toContain(RAPPEL_GRACE_EMAIL_TYPE)
    expect(TRANSACTIONAL_EMAIL_TYPES).toContain(CONSTAT_ABONNEMENT_EMAIL_TYPE)
    expect(RAPPEL_GRACE_EMAIL_TYPE).toBe('abonnement_grace_rappel')
    expect(CONSTAT_ABONNEMENT_EMAIL_TYPE).toBe('abonnement_constat')
  })

  it('should expose the rappels version type bound to its category', () => {
    expect(ADMIN_VERSION_TYPES).toContain('rappels')
    expect(VERSION_CATEGORIE_PAR_TYPE.rappels).toBe('rappels')
    expect(schemasCreationVersion.rappels).toBe(schemaCreerVersionRappels)
  })
})

function messages(valeurs: unknown): string[] {
  const resultat = schemaValeursRappels.safeParse(valeurs)
  return resultat.success ? [] : resultat.error.issues.map((issue) => `${issue.path.join('.')}|${issue.message}`)
}

describe('CA-R03 : schemaValeursRappels accepte', () => {
  it.each<[string, ConfigRappels]>([
    ['la configuration par défaut', { avantEcheanceJours: [7, 3, 0], graceApresJours: [1, 4] }],
    ['aucun rappel de grâce', { avantEcheanceJours: [7, 3, 0], graceApresJours: [] }],
    ['un seul rappel avant l’échéance', { avantEcheanceJours: [0], graceApresJours: [] }],
    ['les bornes 30 et 5 valeurs', { avantEcheanceJours: [30, 20, 10, 5, 0], graceApresJours: [1, 3, 5, 7, 30] }],
    ['un écart d’exactement 2 jours', { avantEcheanceJours: [10, 8], graceApresJours: [1, 3] }],
  ])('should accept %s', (_libelle, valeurs) => {
    expect(schemaValeursRappels.safeParse(valeurs).success).toBe(true)
  })
})

describe('CA-R04 : schemaValeursRappels refuse', () => {
  const ORDRE = 'Les jours doivent aller du plus éloigné au plus proche.'
  const ECART = 'Deux rappels doivent être espacés d\'au moins 2 jours.'

  it('should refuse an ascending order before the due date, with the vouvoiement message on the offending item', () => {
    expect(messages({ avantEcheanceJours: [0, 3, 7], graceApresJours: [1, 4] })).toEqual([`avantEcheanceJours.1|${ORDRE}`])
  })

  it('should refuse a duplicate and a gap under 2 days on both lists', () => {
    expect(messages({ avantEcheanceJours: [3, 3], graceApresJours: [] })).toEqual([`avantEcheanceJours.1|${ORDRE}`])
    expect(messages({ avantEcheanceJours: [3, 2], graceApresJours: [] })).toEqual([`avantEcheanceJours.1|${ECART}`])
    expect(messages({ avantEcheanceJours: [7], graceApresJours: [4, 4] }).length).toBe(1)
    expect(messages({ avantEcheanceJours: [7], graceApresJours: [4, 5] })).toEqual([`graceApresJours.1|${ECART}`])
  })

  it('should refuse a descending grace list', () => {
    expect(messages({ avantEcheanceJours: [7], graceApresJours: [4, 1] }).length).toBe(1)
  })

  it.each([
    ['31 days before', { avantEcheanceJours: [31], graceApresJours: [] }],
    ['31 days of grace', { avantEcheanceJours: [7], graceApresJours: [31] }],
    ['a negative day before', { avantEcheanceJours: [-1], graceApresJours: [] }],
    ['day 0 of grace', { avantEcheanceJours: [7], graceApresJours: [0] }],
    ['a fractional day', { avantEcheanceJours: [7.5], graceApresJours: [] }],
    ['an empty list before the due date', { avantEcheanceJours: [], graceApresJours: [1] }],
    ['six values before', { avantEcheanceJours: [20, 15, 10, 7, 3, 0], graceApresJours: [] }],
    ['six values of grace', { avantEcheanceJours: [7], graceApresJours: [1, 3, 5, 7, 9, 11] }],
    ['an extra key', { avantEcheanceJours: [7], graceApresJours: [], autre: 1 }],
    ['a missing list', { avantEcheanceJours: [7] }],
    ['a string day', { avantEcheanceJours: ['7'], graceApresJours: [] }],
  ])('should refuse %s', (_libelle, valeurs) => {
    expect(schemaValeursRappels.safeParse(valeurs).success).toBe(false)
  })

  it('should only accept the key « abonnement » on creation and require a motive', () => {
    const base = { valeurs: RAPPELS_DEFAUT, motif: 'Calendrier plus serré' }
    expect(schemaCreerVersionRappels.safeParse({ ...base, cle: 'abonnement' }).success).toBe(true)
    expect(schemaCreerVersionRappels.safeParse({ ...base, cle: 'inscription' }).success).toBe(false)
    expect(schemaCreerVersionRappels.safeParse({ ...base, cle: 'abonnement', extra: 1 }).success).toBe(false)
    const invalide = schemaCreerVersionRappels.safeParse({ ...base, cle: 'abonnement', valeurs: { avantEcheanceJours: [7], graceApresJours: [4, 1] } })
    expect(invalide.success ? [] : invalide.error.issues.map((i) => i.path.join('.'))).toEqual(['valeurs.graceApresJours.1'])
  })
})
