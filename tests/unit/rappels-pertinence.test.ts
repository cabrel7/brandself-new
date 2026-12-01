// R1 (docs/specs/R1-rappels-grace.md §3, §5) : fonctions pures du Lot B (calcul des jours, pertinence, occurrences, contenus).
import { describe, expect, it } from 'vitest'
import { buildTransactionalEmail } from '../../server/services/emails/contenus'
import type { TransactionalEmailContent } from '../../server/services/emails/contenus'
import { constatDu, instantConstatAbonnement, rappelDu, rappelGraceDu } from '../../server/services/notifications/abonnements'
import {
  analyserOccurrenceConstat,
  analyserOccurrenceGrace,
  analyserOccurrenceRappel,
  construireOccurrenceConstat,
  construireOccurrenceGrace,
  construireOccurrenceRappel,
  dernierJourGraceEffectif,
  evaluerPertinence,
  finGraceEffective,
  situationGraceManuelle,
} from '../../server/services/notifications/pertinence'
import type { FaitsAbonnementGrace } from '../../server/services/notifications/pertinence'
import { paliersGraceEffectifs } from '../../shared/rappels-abonnement'

const DOUALA = 'Africa/Douala'
const PARIS = 'Europe/Paris'
// Référence du §5 : Africa/Douala (UTC+1), échéance alignée, D = 11 déc., G = 7, 9 h locale = 08:00Z.
const EXPIRE = new Date('2026-12-11T23:00:00.000Z')
const GRACE_JUSQUAU = new Date('2026-12-18T23:00:00.000Z')
const PALIERS_7 = paliersGraceEffectifs([1, 4], 7)
const z = (iso: string): Date => new Date(iso)

describe('instantConstatAbonnement', () => {
  it('should be 9 h local on the day grace ends (reference: 19 Dec 08:00Z)', () => {
    expect(instantConstatAbonnement(EXPIRE, 7, DOUALA)).toEqual(z('2026-12-19T08:00:00.000Z'))
  })

  it('should be the day after at 9 h when the deadline is not aligned on midnight (R23: 20 Dec)', () => {
    expect(instantConstatAbonnement(z('2026-12-12T13:37:00.000Z'), 7, DOUALA)).toEqual(z('2026-12-20T08:00:00.000Z'))
  })

  it('should be the 12th at 9 h without grace (G = 0)', () => {
    expect(instantConstatAbonnement(EXPIRE, 0, DOUALA)).toEqual(z('2026-12-12T08:00:00.000Z'))
  })

  it('should fall back to Africa/Douala for an invalid time zone', () => {
    expect(instantConstatAbonnement(EXPIRE, 7, 'Nope/Nope')).toEqual(z('2026-12-19T08:00:00.000Z'))
  })

  it('should keep 9 h wall-clock across the spring DST change in Europe/Paris (grace spans 28 Mar 2027)', () => {
    // Échéance : minuit local du 26 mars 2027 (CET, 23:00Z le 25). Grâce 7 jours civils : 2 avril 00:00 CEST = 22:00Z le 1er.
    const expire = z('2027-03-25T23:00:00.000Z')
    expect(instantConstatAbonnement(expire, 7, PARIS)).toEqual(z('2027-04-02T07:00:00.000Z'))
  })

  it('should keep 9 h wall-clock across the autumn DST change in Europe/Paris (grace spans 31 Oct 2027)', () => {
    // Échéance : 28 oct. 00:00 CEST = 22:00Z le 27. Grâce 7 jours civils : 4 nov. 00:00 CET = 23:00Z le 3. Constat 9 h CET = 08:00Z.
    const expire = z('2027-10-27T22:00:00.000Z')
    expect(instantConstatAbonnement(expire, 7, PARIS)).toEqual(z('2027-11-04T08:00:00.000Z'))
  })
})

describe('rappelGraceDu', () => {
  it.each([
    ['2026-12-12T08:00:00.000Z', 1],
    ['2026-12-15T08:00:00.000Z', 4],
    ['2026-12-18T08:00:00.000Z', 7],
    ['2026-12-18T13:59:00.000Z', 7],
  ])('should give a grace step at %s: G%i', (iso, attendu) => {
    expect(rappelGraceDu(EXPIRE, DOUALA, z(iso), PALIERS_7)).toBe(attendu)
  })

  it.each([
    ['2026-12-12T07:55:00.000Z', 'before 9 h local'],
    ['2026-12-12T14:00:00.000Z', 'after the 9 h-15 h window'],
    ['2026-12-13T08:00:00.000Z', 'J+2 is no step'],
    ['2026-12-11T08:00:00.000Z', 'still paid'],
    ['2026-12-19T08:00:00.000Z', 'grace is over'],
  ])('should give nothing at %s (%s)', (iso) => {
    expect(rappelGraceDu(EXPIRE, DOUALA, z(iso), PALIERS_7)).toBeNull()
  })

  it('should give nothing without steps (G = 0)', () => {
    expect(rappelGraceDu(EXPIRE, DOUALA, z('2026-12-12T08:00:00.000Z'), paliersGraceEffectifs([1, 4], 0))).toBeNull()
  })

  it('should drop the step the day before the last one (G = 3: G1, G3, never G4)', () => {
    const paliers = paliersGraceEffectifs([1, 4], 3)
    expect(rappelGraceDu(EXPIRE, DOUALA, z('2026-12-12T08:00:00.000Z'), paliers)).toBe(1)
    expect(rappelGraceDu(EXPIRE, DOUALA, z('2026-12-14T08:00:00.000Z'), paliers)).toBe(3)
    expect(rappelGraceDu(EXPIRE, DOUALA, z('2026-12-15T08:00:00.000Z'), paliers)).toBeNull()
  })

  it('should not give the last step after a non-aligned grace end (R23: G7 on the 19th, only before 14:37 local)', () => {
    const expire = z('2026-12-12T13:37:00.000Z')
    expect(rappelGraceDu(expire, DOUALA, z('2026-12-19T08:00:00.000Z'), PALIERS_7)).toBe(7)
    expect(rappelGraceDu(expire, DOUALA, z('2026-12-19T13:45:00.000Z'), PALIERS_7)).toBeNull()
  })

  it('should follow wall-clock days in Europe/Paris across the DST change (J+3 on 28 Mar 2027 at 09:00 CEST)', () => {
    // Dernier jour payé : 25 mars 2027 (échéance 26 mars 00:00 CET = 23:00Z le 25). J+3 = 28 mars (jour de 23 h), 9 h CEST = 07:00Z.
    const expire = z('2027-03-25T23:00:00.000Z')
    expect(rappelGraceDu(expire, PARIS, z('2027-03-28T07:00:00.000Z'), [3, 7])).toBe(3)
    expect(rappelGraceDu(expire, PARIS, z('2027-03-28T06:55:00.000Z'), [3, 7])).toBeNull()
  })
})

describe('constatDu', () => {
  it.each([
    ['2026-12-19T08:00:00.000Z', true],
    ['2026-12-19T07:00:00.000Z', false],
    ['2026-12-21T08:00:00.000Z', true],
    ['2026-12-22T08:00:00.000Z', true],
    ['2026-12-22T08:01:00.000Z', false],
  ])('should answer for %s: %s (G = 7)', (iso, attendu) => {
    expect(constatDu(EXPIRE, DOUALA, z(iso), 7)).toBe(attendu)
  })

  it('should be due the 12th with G = 0', () => {
    expect(constatDu(EXPIRE, DOUALA, z('2026-12-12T08:00:00.000Z'), 0)).toBe(true)
  })
})

describe('constatDu : rattrapage dans la fenêtre 9 h-15 h locale (G = 7)', () => {
  it.each([
    ['2026-12-19T20:00:00.000Z', true, 'le jour prévu, tout instant après l’instant prévu'],
    ['2026-12-20T03:00:00.000Z', false, 'la nuit du lendemain (04:00 local)'],
    ['2026-12-20T08:00:00.000Z', true, 'le lendemain à 9 h locale'],
    ['2026-12-20T14:00:00.000Z', false, 'le lendemain à 15 h locale (fin de fenêtre exclue)'],
    ['2026-12-21T13:59:00.000Z', true, 'le surlendemain à 14:59 local'],
  ])('should answer at %s: %s (%s)', (iso, attendu) => {
    expect(constatDu(EXPIRE, DOUALA, z(iso), 7)).toBe(attendu)
  })
})

describe('CA-R23 bis : échéance entre minuit et 9 h locale (07:30Z = 08:30 à Douala)', () => {
  const MATIN = z('2026-12-12T07:30:00.000Z')

  it('should put the last reminder (G7) on the 18th, the last day whose 9 h is inside the grace, not on the 19th', () => {
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-18T08:00:00.000Z'), PALIERS_7)).toBe(7)
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-19T08:00:00.000Z'), PALIERS_7)).toBeNull()
  })

  it('should keep the earlier steps and drop none that is two days before the last day', () => {
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-13T08:00:00.000Z'), PALIERS_7)).toBe(1)
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-16T08:00:00.000Z'), PALIERS_7)).toBe(4)
  })

  it('should drop a step that would fall the day before the effective last day (G = 6: G4 would be the 16th, last is the 17th)', () => {
    const paliers = paliersGraceEffectifs([1, 4], 6)
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-16T08:00:00.000Z'), paliers)).toBeNull()
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-17T08:00:00.000Z'), paliers)).toBe(6)
  })

  it('should put the constat on the 19th at 08:00Z, after the end of the grace (G = 7), the 13th (G = 1) and the 12th (G = 0)', () => {
    expect(instantConstatAbonnement(MATIN, 7, DOUALA)).toEqual(z('2026-12-19T08:00:00.000Z'))
    expect(instantConstatAbonnement(MATIN, 1, DOUALA)).toEqual(z('2026-12-13T08:00:00.000Z'))
    expect(instantConstatAbonnement(MATIN, 0, DOUALA)).toEqual(z('2026-12-12T08:00:00.000Z'))
  })

  it('should give no grace reminder for a 1-day grace (R1: J0 then the notice only), the notice staying the day after the last effective day', () => {
    const paliers = paliersGraceEffectifs([1, 4], 1)
    expect(paliers).toEqual([])
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-12T08:00:00.000Z'), paliers)).toBeNull()
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-13T08:00:00.000Z'), paliers)).toBeNull()
    expect(dernierJourGraceEffectif(MATIN, 1, DOUALA)).toBe(0)
    expect(constatDu(MATIN, DOUALA, z('2026-12-13T08:00:00.000Z'), 1)).toBe(true)
  })

  it('should give no reminder for G = 0 and the constat the same day', () => {
    expect(rappelGraceDu(MATIN, DOUALA, z('2026-12-12T08:00:00.000Z'), paliersGraceEffectifs([1, 4], 0))).toBeNull()
    expect(constatDu(MATIN, DOUALA, z('2026-12-12T08:00:00.000Z'), 0)).toBe(true)
  })

  it('should write the last effective day in the e-mails (« jusqu’au 18 décembre 2026 inclus »)', () => {
    expect(dernierJourGraceEffectif(MATIN, 7, DOUALA)).toBe(6)
    expect(dernierJourGraceEffectif(EXPIRE, 7, DOUALA)).toBe(7)
    expect(finGraceEffective(MATIN, 7, DOUALA)).toEqual(z('2026-12-18T23:00:00.000Z'))
    expect(finGraceEffective(EXPIRE, 7, DOUALA)).toEqual(GRACE_JUSQUAU)
  })

  it('should apply the same rule in Europe/Paris across the spring DST change (expiry 06:30 local on 26 Mar 2027, G = 3)', () => {
    const expire = z('2027-03-26T05:30:00.000Z')
    const paliers = paliersGraceEffectifs([1, 4], 3)
    // Dernier jour effectif : le 28 mars (jour de 23 h), 9 h CEST = 07:00Z ; la fin de grâce (29 mars 06:30 CEST) précède le 9 h du 29.
    expect(rappelGraceDu(expire, PARIS, z('2027-03-28T07:00:00.000Z'), paliers)).toBe(3)
    expect(rappelGraceDu(expire, PARIS, z('2027-03-29T07:00:00.000Z'), paliers)).toBeNull()
    expect(instantConstatAbonnement(expire, 3, PARIS)).toEqual(z('2027-03-29T07:00:00.000Z'))
  })
})

describe('rappelDu (calendrier configurable)', () => {
  it('should accept an arbitrary step such as J-10', () => {
    expect(rappelDu(EXPIRE, DOUALA, z('2026-12-01T08:00:00.000Z'), [10, 3, 0])).toBe(10)
  })
})

describe('occurrences', () => {
  it('should round-trip J, G and FIN keys with the exact ISO date', () => {
    expect(construireOccurrenceRappel(10, EXPIRE)).toBe('J10:2026-12-11T23:00:00.000Z')
    expect(analyserOccurrenceRappel('J10:2026-12-11T23:00:00.000Z')).toEqual({ jours: 10, expireLe: EXPIRE })
    expect(construireOccurrenceGrace(4, EXPIRE)).toBe('G4:2026-12-11T23:00:00.000Z')
    expect(analyserOccurrenceGrace('G4:2026-12-11T23:00:00.000Z')).toEqual({ jours: 4, expireLe: EXPIRE })
    expect(construireOccurrenceConstat(EXPIRE)).toBe('FIN:2026-12-11T23:00:00.000Z')
    expect(analyserOccurrenceConstat('FIN:2026-12-11T23:00:00.000Z')).toEqual(EXPIRE)
  })

  it.each(['G0:2026-12-11T23:00:00.000Z', 'G31:2026-12-11T23:00:00.000Z', 'G04:2026-12-11T23:00:00.000Z', 'G4:2026-12-11', 'J4:2026-12-11T23:00:00.000Z', ''])(
    'should refuse the malformed grace key %j',
    (occurrence) => {
      expect(analyserOccurrenceGrace(occurrence)).toBeNull()
    },
  )

  it.each(['FIN:2026-12-11', 'FIN:2026-12-12T00:00:00.000+01:00', 'FIN2026-12-11T23:00:00.000Z', 'G1:2026-12-11T23:00:00.000Z'])(
    'should refuse the malformed ending key %j',
    (occurrence) => {
      expect(analyserOccurrenceConstat(occurrence)).toBeNull()
    },
  )

  it('should refuse to build out-of-range steps', () => {
    expect(() => construireOccurrenceGrace(0, EXPIRE)).toThrow(RangeError)
    expect(() => construireOccurrenceGrace(31, EXPIRE)).toThrow(RangeError)
    expect(() => construireOccurrenceRappel(-1, EXPIRE)).toThrow(RangeError)
  })

  it('should keep every key within 32 characters of [0-9A-Z:.-]', () => {
    for (const occurrence of [construireOccurrenceRappel(30, EXPIRE), construireOccurrenceGrace(30, EXPIRE), construireOccurrenceConstat(EXPIRE)]) {
      expect(occurrence.length).toBeLessThanOrEqual(32)
      expect(occurrence).toMatch(/^[0-9A-Z:.-]*$/)
    }
  })
})

function faits(extra: Partial<FaitsAbonnementGrace> = {}): FaitsAbonnementGrace {
  return { origine: 'paiement', expireLe: EXPIRE, graceJours: 7, fuseau: DOUALA, destinataire: true, ...extra }
}

const CREE = z('2026-12-15T08:00:00.000Z')
const grace = (occurrence: string, abonnement: FaitsAbonnementGrace | null) =>
  ({ type: 'abonnement_grace_rappel', occurrence, createdAt: CREE, abonnement }) as const
const constat = (occurrence: string, abonnement: FaitsAbonnementGrace | null) =>
  ({ type: 'abonnement_constat', occurrence, createdAt: z('2026-12-19T08:00:00.000Z'), abonnement }) as const

describe('pertinence du rappel de grâce', () => {
  const G4 = construireOccurrenceGrace(4, EXPIRE)
  const NOW = z('2026-12-15T08:05:00.000Z')

  it('should let a nominal reminder go', () => {
    expect(evaluerPertinence(grace(G4, faits()), NOW)).toBeNull()
  })

  it.each([
    ['missing subscription', grace(G4, null), 'ENTITE_INTROUVABLE'],
    ['unreadable key', grace('G4:nimporte', faits()), 'RAPPEL_PERIME'],
    ['renewed (other deadline)', grace(G4, faits({ expireLe: z('2027-01-10T23:00:00.000Z') })), 'ABONNEMENT_RENOUVELE'],
    ['trial origin', grace(G4, faits({ origine: 'essai' })), 'RAPPEL_PERIME'],
    ['grace reduced below the step', grace(G4, faits({ graceJours: 3 })), 'RAPPEL_PERIME'],
    ['no recipient', grace(G4, faits({ destinataire: false })), 'DESTINATAIRE_ABSENT'],
  ])('should cancel: %s', (_nom, entree, code) => {
    expect(evaluerPertinence(entree, NOW)).toBe(code)
  })

  it('should cancel once grace is over', () => {
    expect(evaluerPertinence(grace(G4, faits()), GRACE_JUSQUAU)).toBe('RAPPEL_PERIME')
  })

  it('should cancel a line older than the 6 h catch-up', () => {
    expect(evaluerPertinence(grace(G4, faits()), z('2026-12-15T14:01:00.000Z'))).toBe('RAPPEL_PERIME')
  })

  it('should keep the order: renewed wins over trial origin and recipient', () => {
    expect(evaluerPertinence(grace(G4, faits({ expireLe: z('2027-01-10T23:00:00.000Z'), origine: 'essai', destinataire: false })), NOW)).toBe('ABONNEMENT_RENOUVELE')
  })
})

describe('pertinence du rappel de grâce MANUEL (A3 pendant la grâce)', () => {
  const MANUEL = 'MANUEL:2026-12-14T10:15:00.000Z'
  const NOW = z('2026-12-14T10:16:00.000Z')
  const manuelCree = (abonnement: FaitsAbonnementGrace | null) =>
    ({ type: 'abonnement_grace_rappel', occurrence: MANUEL, createdAt: z('2026-12-14T10:15:00.000Z'), abonnement }) as const

  it('should let a manual reminder go during the grace', () => {
    expect(evaluerPertinence(manuelCree(faits()), NOW)).toBeNull()
  })

  it.each([
    ['missing subscription', null, 'ENTITE_INTROUVABLE'],
    ['renewed (deadline in the future)', faits({ expireLe: z('2027-01-10T23:00:00.000Z') }), 'ABONNEMENT_RENOUVELE'],
    ['trial origin', faits({ origine: 'essai' }), 'RAPPEL_PERIME'],
    ['grace reduced: the grace is over', faits({ graceJours: 2 }), 'RAPPEL_PERIME'],
    ['no recipient', faits({ destinataire: false }), 'DESTINATAIRE_ABSENT'],
  ])('should cancel: %s', (_nom, abonnement, code) => {
    expect(evaluerPertinence(manuelCree(abonnement), NOW)).toBe(code)
  })

  it('should cancel a manual line older than the 6 h catch-up and refuse a malformed key', () => {
    expect(evaluerPertinence(manuelCree(faits()), z('2026-12-14T16:16:00.000Z'))).toBe('RAPPEL_PERIME')
    expect(evaluerPertinence({ ...manuelCree(faits()), occurrence: 'MANUEL:hier' }, NOW)).toBe('RAPPEL_PERIME')
  })

  it('should compute the grace day and the last day at sending time', () => {
    expect(situationGraceManuelle(EXPIRE, z('2026-12-14T10:00:00.000Z'), 7, DOUALA)).toEqual({ jours: 3, dernierJour: false })
    expect(situationGraceManuelle(EXPIRE, z('2026-12-18T10:00:00.000Z'), 7, DOUALA)).toEqual({ jours: 7, dernierJour: true })
    // Échéance avant 9 h (07:30Z = 08:30 local) : le dernier jour effectif est le 18.
    expect(situationGraceManuelle(z('2026-12-12T07:30:00.000Z'), z('2026-12-18T10:00:00.000Z'), 7, DOUALA)).toEqual({ jours: 6, dernierJour: true })
  })
})

describe('pertinence du constat de fin d’abonnement', () => {
  const FIN = construireOccurrenceConstat(EXPIRE)
  const NOW = z('2026-12-19T08:05:00.000Z')

  it('should let a nominal ending notice go', () => {
    expect(evaluerPertinence(constat(FIN, faits()), NOW)).toBeNull()
  })

  it.each([
    ['missing subscription', constat(FIN, null), 'ENTITE_INTROUVABLE'],
    ['unreadable key', constat('FIN:2026-12-11', faits()), 'RAPPEL_PERIME'],
    ['renewed', constat(FIN, faits({ expireLe: z('2027-01-10T23:00:00.000Z') })), 'ABONNEMENT_RENOUVELE'],
    ['trial origin', constat(FIN, faits({ origine: 'essai' })), 'RAPPEL_PERIME'],
    ['grace lengthened since the posting', constat(FIN, faits({ graceJours: 10 })), 'RAPPEL_PERIME'],
    ['no recipient', constat(FIN, faits({ destinataire: false })), 'DESTINATAIRE_ABSENT'],
  ])('should cancel: %s', (_nom, entree, code) => {
    expect(evaluerPertinence(entree, NOW)).toBe(code)
  })

  it('should cancel before the end of grace and more than 3 days after the planned instant', () => {
    expect(evaluerPertinence(constat(FIN, faits()), z('2026-12-18T23:00:00.000Z'))).toBeNull() // fin de grâce atteinte
    expect(evaluerPertinence(constat(FIN, faits()), z('2026-12-18T22:59:00.000Z'))).toBe('RAPPEL_PERIME')
    expect(evaluerPertinence(constat(FIN, faits()), z('2026-12-22T08:00:00.000Z'))).toBeNull()
    expect(evaluerPertinence(constat(FIN, faits()), z('2026-12-22T08:01:00.000Z'))).toBe('RAPPEL_PERIME')
  })
})

const SITE = 'https://jesuis.pro'
const baseContenu = { outboxId: 'o1', generatedAt: CREE, destinataire: 'a@exemple.test', prenom: 'Awa', fuseau: DOUALA, siteUrl: SITE }
const construire = (c: TransactionalEmailContent) => buildTransactionalEmail(c)

describe('contenus des e-mails de grâce et de constat', () => {
  const ordinaire = construire({ ...baseContenu, type: 'abonnement_grace_rappel', expireLe: EXPIRE, graceJusquau: GRACE_JUSQUAU, dernierJour: false, periodeMois: 3 })
  const dernier = construire({ ...baseContenu, type: 'abonnement_grace_rappel', expireLe: EXPIRE, graceJusquau: GRACE_JUSQUAU, dernierJour: true, periodeMois: 3 })
  const fin = construire({ ...baseContenu, type: 'abonnement_constat', graceJusquau: GRACE_JUSQUAU, periodeMois: 3 })

  it('should write the ordinary grace reminder with both dates, the renewal link and no unsubscribe', () => {
    expect(ordinaire.subject).toBe('Votre abonnement est arrivé à échéance')
    expect(ordinaire.text).toContain('11 décembre 2026')
    expect(ordinaire.text).toContain('18 décembre 2026 inclus')
    expect(ordinaire.text).toContain(`${SITE}/studio/compte?periode=3#abonnement`)
    expect(ordinaire.html).toContain('18 décembre 2026 inclus')
    expect(ordinaire.headers).toBeUndefined()
  })

  it('should write the last-day variant', () => {
    expect(dernier.subject).toBe('Dernier jour de votre période de grâce')
    expect(dernier.text).toContain("Demain, votre vitrine reviendra au plan gratuit.")
  })

  it('should write the ending notice', () => {
    expect(fin.subject).toBe('Votre abonnement est terminé')
    expect(fin.text).toContain('revenue au plan gratuit')
    expect(fin.text).toContain('rien n\'est supprimé')
    expect(fin.text).toContain('18 décembre 2026')
    expect(fin.text).toContain(`${SITE}/studio/compte?periode=3#abonnement`)
    expect(fin.headers).toBeUndefined()
  })

  it('should not talk about a grace period in the ending notice when there is none', () => {
    const sans = construire({ ...baseContenu, type: 'abonnement_constat', graceJusquau: EXPIRE, periodeMois: 3, sansGrace: true })
    expect(sans.text).not.toContain('période de grâce')
    expect(sans.text).toContain('11 décembre 2026')
  })

  it('should escape a first name in the HTML and keep it raw in the text', () => {
    const piege = construire({ ...baseContenu, prenom: '<b>Awa</b>', type: 'abonnement_constat', graceJusquau: GRACE_JUSQUAU, periodeMois: 3 })
    expect(piege.html).not.toContain('<b>Awa</b>')
    expect(piege.html).toContain('&lt;b&gt;')
  })

  it('should show no amount and no forbidden word', () => {
    for (const message of [ordinaire, dernier, fin]) {
      const texte = `${message.subject}\n${message.text}`
      expect(texte).not.toMatch(/FCFA|XAF|€/)
      expect(texte).not.toMatch(/\b(espace|bloc|module|widget|section)\b/i)
    }
  })

  it('should fix « 0 jours » and « 1 jours » in the J-n e-mail and keep G = 7 as before', () => {
    const jn = (graceJours: number) =>
      construire({ ...baseContenu, type: 'abonnement_rappel', jours: 3, expireLe: EXPIRE, periodeMois: 1, graceJours }).text
    expect(jn(0)).toContain('votre vitrine revient au plan gratuit dès le lendemain.')
    expect(jn(0)).not.toContain('0 jours')
    expect(jn(1)).toContain("période de grâce d'un jour")
    expect(jn(1)).not.toContain('1 jours')
    expect(jn(7)).toContain('période de grâce de 7 jours, puis votre vitrine revient au plan gratuit.')
  })
})
