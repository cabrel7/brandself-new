import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { abonnements, emailsTransactionnels, users, vitrines } from '../../shared/db/schema'
import { RAPPELS_DEFAUT } from '../../shared/rappels-abonnement'
import { db } from '../../server/utils/db'
import { preparerConfigurationA5 } from './support/admin-a5'
import { viderCacheReglages } from './support/admin-a4'
import { moduleLectureConfiguration } from './support/essai'
import { insererOutbox, lireOutbox, RecordingTransport, changerFuseau, utc } from './support/notifications'
import { espionnerJournaux, traiter } from './support/planification'
import type { EspionJournaux } from './support/planification'
import {
  abonneRappels, fixerGrace, ISO_REF, joursDecembre, occurrencesDe, offrirParAdmin, planifier, poserVersionRappels,
  poseesParInstant, prolongerParPaiement, TYPE_CONSTAT, TYPE_GRACE,
} from './support/rappels'

// R1 (docs/specs/R1-rappels-grace.md §5) : rappels PENDANT la grâce (`G{n}`) et constat de fin d'abonnement payé (`FIN`).
// VRAIE base, VRAI planificateur, VRAI pipeline d'envoi de l'outbox ; seuls l'horloge (injectée) et le transport sont factices.
// Référence : Africa/Douala (UTC+1), origine `paiement`, `expire_le = 2026-12-11T23:00:00Z` (dernier jour payé le 11 décembre),
// grâce de 7 jours (du 12 au 18 décembre), `graceJusquau = 2026-12-18T23:00:00Z`, « 9 h locale » = 08:00Z.

preparerConfigurationA5()
let journaux: EspionJournaux | undefined

beforeEach(async () => {
  // Le réglage de grâce vit dans une table vidée par `setup.ts` ; son cache de processus, non.
  await viderCacheReglages()
})

afterEach(() => {
  journaux?.restaurer()
  journaux = undefined
})

const G = (n: number, iso: string = ISO_REF) => `G${n}:${iso}`
const FIN = (iso: string = ISO_REF) => `FIN:${iso}`
const espaces = (texte: string) => texte.replaceAll(/[\s\u202F\u00A0]+/gu, ' ')

/** Pose la ligne due à `instant` (planificateur réel) et renvoie la dernière ligne du type demandé. */
async function poser(instant: string, type: typeof TYPE_GRACE | typeof TYPE_CONSTAT = TYPE_GRACE) {
  await planifier(instant)
  const ligne = (await lireOutbox({ type })).at(-1)
  if (!ligne) throw new Error(`Aucune ligne ${type} posée à ${instant}.`)
  return ligne
}

// =============================================================================================
// CA-R10 : pose d'un rappel de grâce
// =============================================================================================

describe('rappel de grâce G1 (CA-R10)', () => {
  it('should plan one transactional line `G1:<expire ISO>` on the subscription at 09:00 local on the first day of grace', async () => {
    const { abonnement } = await abonneRappels()

    const resultat = await planifier('2026-12-12T08:00:00.000Z')

    expect(resultat).toMatchObject({ rappelsGrace: 1, constatsAbonnement: 0 })
    const lignes = await lireOutbox({ entiteId: abonnement.id })
    expect(lignes).toHaveLength(1)
    expect(lignes[0]).toMatchObject({
      type: TYPE_GRACE,
      entiteType: 'abonnement',
      entiteId: abonnement.id,
      occurrence: 'G1:2026-12-11T23:00:00.000Z',
      categorie: 'transactionnel',
      statut: 'en_attente',
      tentatives: 0,
    })
    expect(lignes[0]?.prochaineTentative?.toISOString()).toBe('2026-12-12T08:00:00.000Z')
    expect(lignes[0]?.createdAt.toISOString()).toBe('2026-12-12T08:00:00.000Z')
    expect(lignes[0]?.occurrence.length).toBeLessThanOrEqual(32)
  })

  it('should plan nothing on the last paid day (11 December: J0 of the existing calendar, never a grace reminder)', async () => {
    await abonneRappels()

    const resultat = await planifier('2026-12-11T08:00:00.000Z')

    expect(resultat).toMatchObject({ rappelsGrace: 0, constatsAbonnement: 0 })
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([])
  })
})

// =============================================================================================
// CA-R11 : idempotence, y compris en parallèle ; CA-R12 : fenêtre d'envoi 9 h à 15 h locale
// =============================================================================================

describe('idempotence et fenêtre d\'envoi (CA-R11, CA-R12)', () => {
  it('should keep exactly one line when the planner replays at 08:05 and when three passes run at the same instant', async () => {
    await abonneRappels()

    const premier = await planifier('2026-12-12T08:00:00.000Z')
    const rejeu = await planifier('2026-12-12T08:05:00.000Z')
    await Promise.all([planifier('2026-12-12T08:10:00.000Z'), planifier('2026-12-12T08:10:00.000Z'), planifier('2026-12-12T08:10:00.000Z')])

    expect(premier.rappelsGrace).toBe(1)
    expect(rejeu.rappelsGrace).toBe(0)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([G(1)])
  })

  it('should create the line once over a day of 5-minute ticks, and only inside the 09:00-15:00 local window', async () => {
    await abonneRappels()
    const instants: string[] = []
    // 07:00Z à 16:00Z toutes les 5 minutes (08:00 à 17:00 locale).
    for (let minute = 7 * 60; minute <= 16 * 60; minute += 5) {
      instants.push(`2026-12-12T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00.000Z`)
    }

    const poses = await poseesParInstant(instants)

    // Une seule pose, au premier tick de la fenêtre (08:00Z = 09:00 locale).
    expect(poses).toEqual({ '2026-12-12': [G(1)] })
    const [ligne] = await lireOutbox({ type: TYPE_GRACE })
    expect(ligne?.createdAt.toISOString()).toBe('2026-12-12T08:00:00.000Z')
  })

  it.each([
    ['07:55Z = 08:55 local, one minute before the window', '2026-12-12T07:55:00.000Z'],
    ['14:00Z = 15:00 local, the end of the window is excluded', '2026-12-12T14:00:00.000Z'],
    ['20:00Z, the planner was down all day', '2026-12-12T20:00:00.000Z'],
  ])('should plan nothing at %s', async (_libelle, instant) => {
    await abonneRappels()

    const resultat = await planifier(instant)

    expect(resultat.rappelsGrace).toBe(0)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([])
  })

  it('should still catch up at 14:59:59.999Z (14:59 local)', async () => {
    await abonneRappels()

    const resultat = await planifier('2026-12-12T13:59:59.999Z')

    expect(resultat.rappelsGrace).toBe(1)
  })
})

// =============================================================================================
// CA-R13, R14, R15 : calendrier complet de la référence (G = 7)
// =============================================================================================

describe('calendrier de la référence, grâce de 7 jours (CA-R13, R14, R15)', () => {
  it('should plan G1 on the 12th, G4 on the 15th, G7 on the 18th and the notice on the 19th, nothing on the other days', async () => {
    await abonneRappels()

    const poses = await poseesParInstant(joursDecembre(12, 22))

    expect(poses).toEqual({
      '2026-12-12': [G(1)],
      '2026-12-15': [G(4)],
      '2026-12-18': [G(7)],
      '2026-12-19': [FIN()],
    })
  })

  it('should plan nothing on day 2 (the 13th), the day before G4, and never two grace reminders in two consecutive days', async () => {
    await abonneRappels()
    await planifier('2026-12-12T08:00:00.000Z')

    const treize = await planifier('2026-12-13T08:00:00.000Z')
    const quatorze = await planifier('2026-12-14T08:00:00.000Z')

    expect(treize.rappelsGrace).toBe(0)
    expect(quatorze.rappelsGrace).toBe(0)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([G(1)])
  })

  it('should plan G4 on 15 December at 08:00Z and G7 (last day) on 18 December at 08:00Z', async () => {
    await abonneRappels()

    const quinze = await planifier('2026-12-15T08:00:00.000Z')
    const dixHuit = await planifier('2026-12-18T08:00:00.000Z')

    expect(quinze.rappelsGrace).toBe(1)
    expect(dixHuit.rappelsGrace).toBe(1)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([G(4), G(7)])
  })

  it('should plan the notice `FIN:<expire ISO>` on the 19th at 08:00Z, transactional, and not before (07:00Z)', async () => {
    const { abonnement } = await abonneRappels()

    const tot = await planifier('2026-12-19T07:00:00.000Z')
    const pile = await planifier('2026-12-19T08:00:00.000Z')

    expect(tot.constatsAbonnement).toBe(0)
    expect(pile.constatsAbonnement).toBe(1)
    const lignes = await lireOutbox({ entiteId: abonnement.id, type: TYPE_CONSTAT })
    expect(lignes).toHaveLength(1)
    expect(lignes[0]).toMatchObject({
      entiteType: 'abonnement', occurrence: FIN(), categorie: 'transactionnel', statut: 'en_attente', tentatives: 0,
    })
    expect(lignes[0]?.prochaineTentative?.toISOString()).toBe('2026-12-19T08:00:00.000Z')
  })

  it('should plan the notice once even when the planner passes again on the 19th, 20th and 21st', async () => {
    await abonneRappels()

    await planifier('2026-12-19T08:00:00.000Z')
    await planifier('2026-12-19T08:05:00.000Z')
    await planifier('2026-12-20T08:00:00.000Z')
    await planifier('2026-12-21T08:00:00.000Z')

    expect(await occurrencesDe(TYPE_CONSTAT)).toEqual([FIN()])
  })

  it('should catch the notice up when the planner was stopped (21 December, 2 days late)', async () => {
    await abonneRappels()

    const rattrapage = await planifier('2026-12-21T08:00:00.000Z')

    expect(rattrapage.constatsAbonnement).toBe(1)
    expect(await occurrencesDe(TYPE_CONSTAT)).toEqual([FIN()])
  })

  it('should NOT plan a notice more than 3 days after the planned instant (22 December after 08:00Z): never a notice late by days', async () => {
    const { abonnement } = await abonneRappels()

    const pile = await planifier('2026-12-22T08:00:00.000Z')
    const tardif = await abonneRappels()
    const apres = await planifier('2026-12-22T08:01:00.000Z')

    // Au dernier instant de la fenêtre (3 jours exacts) le constat est encore posé ; une minute plus tard, plus pour un compte qui n'en a pas.
    expect(pile.constatsAbonnement).toBe(1)
    expect(await lireOutbox({ entiteId: abonnement.id, type: TYPE_CONSTAT })).toHaveLength(1)
    expect(apres.constatsAbonnement).toBe(0)
    expect(await lireOutbox({ entiteId: tardif.abonnement.id, type: TYPE_CONSTAT })).toHaveLength(0)
  })

  it('should send no grace reminder after the grace is over (19 December)', async () => {
    await abonneRappels()

    const resultat = await planifier('2026-12-19T08:00:00.000Z')

    expect(resultat.rappelsGrace).toBe(0)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([])
  })
})

// =============================================================================================
// CA-R16 : l'essai est exclu ; CA-R20 : offert et admin comme paiement ; CA-R21 : abonnement actif
// =============================================================================================

describe('origines et états exclus (CA-R16, R20, R21)', () => {
  it('should plan neither grace reminder nor notice for an `essai` subscription (E1 owns its own report)', async () => {
    const { abonnement } = await abonneRappels({ origine: 'essai' })

    const poses = await poseesParInstant(joursDecembre(12, 22))

    expect(poses).toEqual({})
    expect(await lireOutbox({ entiteId: abonnement.id, type: TYPE_GRACE })).toHaveLength(0)
    expect(await lireOutbox({ entiteId: abonnement.id, type: TYPE_CONSTAT })).toHaveLength(0)
  })

  it.each(['offert', 'admin'] as const)('should treat an `%s` subscription like a paid one: G1, G4, G7 then the notice', async (origine) => {
    await abonneRappels({ origine })

    const poses = await poseesParInstant(joursDecembre(12, 22))

    expect(poses).toEqual({
      '2026-12-12': [G(1)],
      '2026-12-15': [G(4)],
      '2026-12-18': [G(7)],
      '2026-12-19': [FIN()],
    })
  })

  it('should plan nothing for a subscription that is still active (expiry in January)', async () => {
    await abonneRappels({ expire: new Date('2027-01-15T23:00:00.000Z') })

    const poses = await poseesParInstant(joursDecembre(12, 22))

    expect(poses).toEqual({})
  })

  it('should plan nothing for a subscription that expired long before the window of the second sweep (October)', async () => {
    await abonneRappels({ expire: new Date('2026-10-01T23:00:00.000Z') })

    const poses = await poseesParInstant(joursDecembre(12, 22))

    expect(poses).toEqual({})
  })

  it('should keep the existing J-7, J-3 and J0 reminders for an `offert` subscription (non-regression)', async () => {
    await abonneRappels({ origine: 'offert' })

    await planifier('2026-12-04T08:00:00.000Z')
    await planifier('2026-12-08T08:00:00.000Z')
    await planifier('2026-12-11T08:00:00.000Z')

    expect(await occurrencesDe('abonnement_rappel')).toEqual([`J0:${ISO_REF}`, `J3:${ISO_REF}`, `J7:${ISO_REF}`])
  })
})

// =============================================================================================
// CA-R17, R18, R19 : G variable (réglage `abonnement.grace_jours`)
// =============================================================================================

describe('durée de grâce variable, réglage A4 `abonnement.grace_jours` (CA-R17, R18, R19)', () => {
  it('should plan G1, G3 (last day) and the notice on the 15th for a 3-day grace, and never G4 nor G2', async () => {
    const { pro } = await abonneRappels()
    await fixerGrace(3, pro.user.id)

    const poses = await poseesParInstant(joursDecembre(12, 22))

    expect(poses).toEqual({
      '2026-12-12': [G(1)],
      '2026-12-14': [G(3)],
      '2026-12-15': [FIN()],
    })
  })

  it('should plan only the notice, on the 12th, when there is no grace (G = 0)', async () => {
    const { pro } = await abonneRappels()
    await fixerGrace(0, pro.user.id)

    const tot = await planifier('2026-12-12T07:00:00.000Z')
    const poses = await poseesParInstant(joursDecembre(11, 22))

    expect(tot.constatsAbonnement).toBe(0)
    expect(poses).toEqual({ '2026-12-12': [FIN()] })
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([])
  })

  it('should plan G1, G4, G10 (last day, the 21st) then the notice on the 22nd for a 10-day grace', async () => {
    const { pro } = await abonneRappels()
    await fixerGrace(10, pro.user.id)

    const poses = await poseesParInstant(joursDecembre(12, 25))

    expect(poses).toEqual({
      '2026-12-12': [G(1)],
      '2026-12-15': [G(4)],
      '2026-12-21': [G(10)],
      '2026-12-22': [FIN()],
    })
  })

  it.each([
    [1, { '2026-12-13': [FIN()] }], // G = 1 : aucun rappel de grâce (J0 le 11, puis l'e-mail de fin le 13)
    [2, { '2026-12-13': [G(2)], '2026-12-14': [FIN()] }],
    [30, { '2026-12-12': [G(1)], '2026-12-15': [G(4)], '2027-01-10': [G(30)], '2027-01-11': [FIN()] }],
  ])('should plan the right days for a grace of %i day(s) (the last day of grace is reminded from G = 2, G = 1 has only the notice)', async (grace, attendu) => {
    const { pro } = await abonneRappels()
    await fixerGrace(grace, pro.user.id)
    const instants = [
      ...joursDecembre(12, 31),
      ...Array.from({ length: 12 }, (_, i) => `2027-01-${String(i + 1).padStart(2, '0')}T08:00:00.000Z`),
    ]

    const poses = await poseesParInstant(instants)

    expect(poses).toEqual(attendu)
  })

  it('should use the grace in force at each pass: shortened to 3 days after G1 was planned, G4 is not planned on the 15th', async () => {
    const { pro } = await abonneRappels()
    await planifier('2026-12-12T08:00:00.000Z')
    await fixerGrace(3, pro.user.id)

    const quinze = await planifier('2026-12-15T08:00:00.000Z')

    expect(quinze.rappelsGrace).toBe(0)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([G(1)])
    expect(await occurrencesDe(TYPE_CONSTAT)).toEqual([FIN()])
  })
})

// =============================================================================================
// CA-R22 : fuseau invalide, sans destinataire ; fuseaux réels ; changement d'heure
// =============================================================================================

describe('fuseau invalide et destinataire (CA-R22)', () => {
  it('should skip an invalid time zone without failing the others, count it in `fuseauxInvalides` and never log it', async () => {
    journaux = espionnerJournaux()
    const valide = await abonneRappels()
    const casse = await abonneRappels()
    await changerFuseau(casse.pro.user.id, 'Mars/Olympus')

    const resultat = await planifier('2026-12-12T08:00:00.000Z')

    expect(resultat.rappelsGrace).toBe(1)
    expect(resultat.fuseauxInvalides).toBe(1)
    expect(await lireOutbox({ entiteId: valide.abonnement.id, type: TYPE_GRACE })).toHaveLength(1)
    expect(await lireOutbox({ entiteId: casse.abonnement.id })).toHaveLength(0)
    expect(journaux.contenu()).not.toContain('Mars/Olympus')
  })

  it('should plan no notice either for an invalid time zone (19 December)', async () => {
    const casse = await abonneRappels()
    await changerFuseau(casse.pro.user.id, 'Mars/Olympus')

    const resultat = await planifier('2026-12-19T08:00:00.000Z')

    expect(resultat.constatsAbonnement).toBe(0)
    expect(resultat.fuseauxInvalides).toBe(1)
  })

  it('should plan nothing for a phone account without any e-mail address, and plan G1 and the notice once a contact e-mail exists', async () => {
    const sans = await abonneRappels({ emailTemporaire: true, emailContact: null })
    const avec = await abonneRappels({ emailTemporaire: true, emailContact: 'contact@exemple.test' })

    const g1 = await planifier('2026-12-12T08:00:00.000Z')
    const fin = await planifier('2026-12-19T08:00:00.000Z')

    expect(g1.rappelsGrace).toBe(1)
    expect(fin.constatsAbonnement).toBe(1)
    expect(await lireOutbox({ entiteId: sans.abonnement.id })).toHaveLength(0)
    expect((await lireOutbox({ entiteId: avec.abonnement.id })).map((l) => l.type).sort()).toEqual([TYPE_CONSTAT, TYPE_GRACE])
  })
})

describe('fuseaux réels et changements d\'heure (CA-R22, risque §7)', () => {
  it('should follow the local day: Pacific/Pago_Pago (UTC-11) gets G1 at 20:00Z on the 12th, not at 08:00Z', async () => {
    // Fin payée = minuit local du 12 décembre = 2026-12-12T11:00Z ; dernier jour payé local : le 11 ; G1 = le 12 à 9 h locale = 20:00Z.
    await abonneRappels({ fuseau: 'Pacific/Pago_Pago', expire: new Date('2026-12-12T11:00:00.000Z') })

    const tot = await planifier('2026-12-12T08:00:00.000Z')
    const pile = await planifier('2026-12-12T20:00:00.000Z')

    expect(tot.rappelsGrace).toBe(0)
    expect(pile.rappelsGrace).toBe(1)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([G(1, '2026-12-12T11:00:00.000Z')])
  })

  it('should follow the local day: Asia/Tokyo (UTC+9) gets G1 at 00:00Z on the 12th', async () => {
    await abonneRappels({ fuseau: 'Asia/Tokyo', expire: new Date('2026-12-11T15:00:00.000Z') })

    const tot = await planifier('2026-12-11T23:55:00.000Z')
    const pile = await planifier('2026-12-12T00:00:00.000Z')

    expect(tot.rappelsGrace).toBe(0)
    expect(pile.rappelsGrace).toBe(1)
  })

  it('should keep 09:00 wall-clock in Europe/Paris across the spring change of 28 March 2027 (G4 at 07:00Z, notice on 1 April at 07:00Z)', async () => {
    // Fin payée = minuit local du 25 mars (CET) ; grâce de 7 jours : du 25 au 31 mars ; heure d'été le 28 mars à 2 h.
    const expire = new Date('2027-03-24T23:00:00.000Z')
    await abonneRappels({ fuseau: 'Europe/Paris', expire })
    const iso = expire.toISOString()

    const poses = await poseesParInstant([
      '2027-03-25T08:00:00.000Z', // G1 : 9 h CET
      '2027-03-28T06:55:00.000Z', // 8 h 55 CEST : trop tôt
      '2027-03-28T07:00:00.000Z', // G4 : 9 h CEST
      '2027-03-31T07:00:00.000Z', // G7 : 9 h CEST, dernier jour
      '2027-04-01T06:55:00.000Z', // trop tôt
      '2027-04-01T07:00:00.000Z', // constat : 9 h CEST
    ])

    expect(poses).toEqual({
      '2027-03-25': [G(1, iso)],
      '2027-03-28': [G(4, iso)],
      '2027-03-31': [G(7, iso)],
      '2027-04-01': [FIN(iso)],
    })
    const [constat] = await lireOutbox({ type: TYPE_CONSTAT })
    expect(constat?.createdAt.toISOString()).toBe('2027-04-01T07:00:00.000Z')
  })
})

// =============================================================================================
// CA-R23 : échéance non alignée sur minuit local
// =============================================================================================

describe('échéance non alignée sur minuit local (CA-R23)', () => {
  const EXPIRE_NON_ALIGNEE = new Date('2026-12-12T13:37:00.000Z')
  const ISO = EXPIRE_NON_ALIGNEE.toISOString()

  it('should end the grace on the 19th: G7 on the 19th at 08:00Z, the notice on the 20th (the day after the end)', async () => {
    await abonneRappels({ expire: EXPIRE_NON_ALIGNEE })

    const poses = await poseesParInstant(joursDecembre(13, 22))

    expect(poses).toEqual({
      '2026-12-13': [G(1, ISO)],
      '2026-12-16': [G(4, ISO)],
      '2026-12-19': [G(7, ISO)],
      '2026-12-20': [FIN(ISO)],
    })
  })

  it('should not plan the last reminder once the exact end of the grace is over on the 19th (13:50Z = 14:50 local, the end is 14:37 local)', async () => {
    await abonneRappels({ expire: EXPIRE_NON_ALIGNEE })

    // 13:50Z = 14:50 local : dans la fenêtre 9-15 h mais après la fin exacte de la grâce (19 décembre 14:37 locale).
    const apres = await planifier('2026-12-19T13:50:00.000Z')

    expect(apres.rappelsGrace).toBe(0)
  })

  it('should plan the last reminder while the grace lasts (13:36Z, one minute before the end)', async () => {
    await abonneRappels({ expire: EXPIRE_NON_ALIGNEE })

    const juste = await planifier('2026-12-19T13:36:00.000Z')

    expect(juste.rappelsGrace).toBe(1)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([G(7, ISO)])
  })

  it('should not plan the notice on the 19th at 09:00 local (the grace is still running at that time)', async () => {
    await abonneRappels({ expire: EXPIRE_NON_ALIGNEE })

    const dixNeuf = await planifier('2026-12-19T08:00:00.000Z')
    const vingt = await planifier('2026-12-20T07:59:00.000Z')

    expect(dixNeuf.constatsAbonnement).toBe(0)
    expect(vingt.constatsAbonnement).toBe(0)
  })
})

// =============================================================================================
// CA-R23 bis : échéance entre minuit et 9 h locale (le 9 h du jour G suit la fin de la grâce)
// =============================================================================================

describe('échéance entre minuit et 9 h locale (CA-R23 bis)', () => {
  const MATIN = new Date('2026-12-12T07:30:00.000Z') // 08:30 à Douala
  const ISO = MATIN.toISOString()

  it('should plan G7 on the 18th (not the 19th, where 9 h is already outside the grace) and the notice on the 19th', async () => {
    await abonneRappels({ expire: MATIN })

    const poses = await poseesParInstant(joursDecembre(12, 22))

    expect(poses).toEqual({
      '2026-12-13': [G(1, ISO)],
      '2026-12-16': [G(4, ISO)],
      '2026-12-18': [G(7, ISO)],
      '2026-12-19': [FIN(ISO)],
    })
  })

  it('should plan only the notice, on the 13th, for a 1-day grace (no grace reminder: G = 1)', async () => {
    const { pro } = await abonneRappels({ expire: MATIN })
    await fixerGrace(1, pro.user.id)

    const poses = await poseesParInstant(joursDecembre(12, 16))

    expect(poses).toEqual({ '2026-12-13': [FIN(ISO)] })
  })

  it('should plan only the notice, on the 13th, for a 1-day grace and an aligned deadline (J0 the 11th, nothing on the 12th)', async () => {
    const { pro } = await abonneRappels()
    await fixerGrace(1, pro.user.id)

    const poses = await poseesParInstant(joursDecembre(12, 16))

    expect(poses).toEqual({ '2026-12-13': [FIN()] })
  })

  it('should plan only the notice, on the 12th, without grace', async () => {
    const { pro } = await abonneRappels({ expire: MATIN })
    await fixerGrace(0, pro.user.id)

    const poses = await poseesParInstant(joursDecembre(12, 16))

    expect(poses).toEqual({ '2026-12-12': [FIN(ISO)] })
  })

  it('should send the last reminder with « jusqu\'au 18 décembre 2026 inclus » and the last-day subject', async () => {
    await abonneRappels({ expire: MATIN })
    const ligne = await poser('2026-12-18T08:00:00.000Z')
    const { transport } = await traiter(ligne.id, utc('2026-12-18T08:01:00.000Z'))

    const message = transport.sends[0]?.message
    expect(message?.subject).toBe('Dernier jour de votre période de grâce')
    expect(espaces(message?.text ?? '')).toContain('Demain, votre vitrine reviendra au plan gratuit.')
  })

  it('should not send the notice at 03:00Z the next morning (04:00 local) after a worker outage, but at 08:00Z', async () => {
    await abonneRappels({ expire: MATIN })

    const nuit = await planifier('2026-12-20T03:00:00.000Z')
    const matin = await planifier('2026-12-20T08:00:00.000Z')

    expect(nuit.constatsAbonnement).toBe(0)
    expect(matin.constatsAbonnement).toBe(1)
  })
})

// =============================================================================================
// CA-R24, R25 : calendrier A5 (version `rappels`)
// =============================================================================================

describe('calendrier A5, version `rappels` (CA-R24, R25)', () => {
  it('should plan J10 for a version [10, 3, 0] and the e-mail leaves, never cancelled at send time', async () => {
    await poserVersionRappels({ avantEcheanceJours: [10, 3, 0], graceApresJours: [1, 4] })
    const { pro } = await abonneRappels()

    const dix = await planifier('2026-12-01T08:00:00.000Z')
    const sept = await planifier('2026-12-04T08:00:00.000Z')
    const [ligne] = await lireOutbox({ type: 'abonnement_rappel' })
    const { ligne: apres, transport } = await traiter(ligne!.id, utc('2026-12-01T08:01:00.000Z'))

    expect(dix.rappelsAbonnement).toBe(1)
    expect(sept.rappelsAbonnement).toBe(0)
    expect(ligne?.occurrence).toBe(`J10:${ISO_REF}`)
    expect(apres).toMatchObject({ statut: 'envoye', erreurCode: null })
    expect(transport.sends).toHaveLength(1)
    expect(transport.dernier.to).toBe(pro.user.email)
    expect(transport.dernier.subject).toMatch(/10 jours/)
  })

  it('should keep the trial on its own steps whatever the version says (J-3 and J0 only)', async () => {
    await poserVersionRappels({ avantEcheanceJours: [10, 3, 0], graceApresJours: [1, 4] })
    await abonneRappels({ origine: 'essai' })

    await planifier('2026-12-01T08:00:00.000Z')
    await planifier('2026-12-08T08:00:00.000Z')

    expect(await occurrencesDe('abonnement_rappel')).toEqual([`J3:${ISO_REF}`])
  })

  it('should use the grace steps of the version: [2, 5] gives G2, G5 and G7 for a 7-day grace', async () => {
    await poserVersionRappels({ avantEcheanceJours: [7, 3, 0], graceApresJours: [2, 5] })
    await abonneRappels()

    const poses = await poseesParInstant(joursDecembre(12, 19))

    expect(poses).toEqual({
      '2026-12-13': [G(2)],
      '2026-12-16': [G(5)],
      '2026-12-18': [G(7)],
      '2026-12-19': [FIN()],
    })
  })

  it('should plan no grace reminder when the version has no grace step (the last day and the notice remain)', async () => {
    await poserVersionRappels({ avantEcheanceJours: [7, 3, 0], graceApresJours: [] })
    await abonneRappels()

    const poses = await poseesParInstant(joursDecembre(12, 22))

    expect(poses).toEqual({ '2026-12-18': [G(7)], '2026-12-19': [FIN()] })
  })

  it('should fall back on the code calendar when the active line is invalid, without ever logging its value (CA-R25)', async () => {
    journaux = espionnerJournaux()
    await poserVersionRappels({ avantEcheanceJours: [3, 7], graceApresJours: [1], marqueurSecret: 'MARQUEUR-R25' })
    await abonneRappels()

    const sept = await planifier('2026-12-04T08:00:00.000Z')
    const { lireCalendrierRappels } = await moduleLectureConfiguration()
    const sansCache = await lireCalendrierRappels({ sansCache: true })
    const avecCache = await lireCalendrierRappels()

    expect(sept.rappelsAbonnement).toBe(1)
    expect(await occurrencesDe('abonnement_rappel')).toEqual([`J7:${ISO_REF}`])
    for (const lu of [sansCache, avecCache]) {
      expect(lu).toMatchObject({ ...RAPPELS_DEFAUT, versionId: 'code' })
    }
    expect(journaux.contenu()).toContain('version_invalide')
    expect(journaux.contenu()).not.toContain('MARQUEUR-R25')
    expect(journaux.contenu()).not.toContain('marqueurSecret')
  })

  it('should read the seeded version 1 (the code calendar) when nobody wrote a version', async () => {
    const { lireCalendrierRappels } = await moduleLectureConfiguration()

    const lu = await lireCalendrierRappels({ sansCache: true })

    expect(lu.valeurs).toEqual(RAPPELS_DEFAUT)
    expect(lu.versionId).toBe('r1000000-rappels-abonnement-1')
  })
})

// =============================================================================================
// CA-R30 à R36 : revalidation à l'envoi, par le pipeline réel de l'outbox (transport capturé)
// =============================================================================================

describe('revalidation à l\'envoi (CA-R30 à R36)', () => {
  it('should cancel G1 with ABONNEMENT_RENOUVELE once a payment was confirmed (real extension), nothing leaves, and plan no more grace for the old date', async () => {
    const { pro } = await abonneRappels()
    const ligne = await poser('2026-12-12T08:00:00.000Z')
    const avant = (await db.select().from(abonnements).where(eq(abonnements.userId, pro.user.id)))[0]!
    await prolongerParPaiement(pro.user.id, utc('2026-12-12T08:30:00.000Z'))
    const apresPaiement = (await db.select().from(abonnements).where(eq(abonnements.userId, pro.user.id)))[0]!

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-12T08:31:00.000Z'))
    const quinze = await planifier('2026-12-15T08:00:00.000Z')

    expect(apresPaiement.expireLe.getTime()).toBeGreaterThan(avant.expireLe.getTime())
    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'ABONNEMENT_RENOUVELE' })
    expect(transport.sends).toHaveLength(0)
    expect(quinze.rappelsGrace).toBe(0)
    expect(await occurrencesDe(TYPE_GRACE)).toEqual([G(1)])
  })

  it('should cancel G4 with ABONNEMENT_RENOUVELE once days were offered by the administration (real service)', async () => {
    const { pro } = await abonneRappels()
    const ligne = await poser('2026-12-15T08:00:00.000Z')
    await offrirParAdmin(pro.user.id, 7, utc('2026-12-15T08:30:00.000Z'))

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-15T08:31:00.000Z'))

    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'ABONNEMENT_RENOUVELE' })
    expect(transport.sends).toHaveLength(0)
  })

  it('should cancel with ENTITE_INTROUVABLE once the subscription is gone (back to the free plan)', async () => {
    const { abonnement } = await abonneRappels()
    const ligne = await poser('2026-12-12T08:00:00.000Z')
    await db.delete(abonnements).where(eq(abonnements.id, abonnement.id))

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'))

    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'ENTITE_INTROUVABLE' })
    expect(transport.sends).toHaveLength(0)
  })

  it('should cancel a G4 with RAPPEL_PERIME when the grace was reduced to 3 days before it was sent', async () => {
    const { pro } = await abonneRappels()
    const ligne = await poser('2026-12-15T08:00:00.000Z')
    await fixerGrace(3, pro.user.id)

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-15T08:01:00.000Z'))

    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'RAPPEL_PERIME' })
    expect(transport.sends).toHaveLength(0)
  })

  it('should send a G4 as the LAST day when the grace was reduced to 4 days before it left (the last day is computed at send time)', async () => {
    const { pro } = await abonneRappels()
    const ligne = await poser('2026-12-15T08:00:00.000Z')
    await fixerGrace(4, pro.user.id)

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-15T08:01:00.000Z'))

    expect(apres.statut).toBe('envoye')
    expect(transport.dernier.subject).toBe('Dernier jour de votre période de grâce')
  })

  it('should still send a G1 when the grace was lengthened to 10 days meanwhile, with the ordinary wording and the new end date', async () => {
    const { pro } = await abonneRappels({ periode: 3 })
    const ligne = await poser('2026-12-12T08:00:00.000Z')
    await fixerGrace(10, pro.user.id)

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'))

    expect(apres.statut).toBe('envoye')
    expect(transport.dernier.subject).toBe('Votre abonnement est arrivé à échéance')
    expect(espaces(transport.dernier.text)).toContain('21 décembre 2026 inclus')
  })

  it('should cancel a line older than 6 hours with RAPPEL_PERIME, and send it at exactly 6 hours', async () => {
    const vieille = await abonneRappels()
    const limite = await abonneRappels()
    await planifier('2026-12-12T08:00:00.000Z')
    const deVieille = (await lireOutbox({ entiteId: vieille.abonnement.id, type: TYPE_GRACE }))[0]!
    const deLimite = (await lireOutbox({ entiteId: limite.abonnement.id, type: TYPE_GRACE }))[0]!

    const tard = await traiter(deVieille.id, utc('2026-12-12T14:00:01.000Z'))
    const pile = await traiter(deLimite.id, utc('2026-12-12T14:00:00.000Z'))

    expect(tard.ligne).toMatchObject({ statut: 'annule', erreurCode: 'RAPPEL_PERIME' })
    expect(tard.transport.sends).toHaveLength(0)
    expect(pile.ligne.statut).toBe('envoye')
  })

  it('should cancel with DESTINATAIRE_ABSENT once the only address (the contact e-mail of a phone account) was removed', async () => {
    const { pro } = await abonneRappels({ emailTemporaire: true, emailContact: 'contact@exemple.test' })
    const ligne = await poser('2026-12-12T08:00:00.000Z')
    await db.update(vitrines).set({ emailContact: null }).where(eq(vitrines.userId, pro.user.id))

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'))

    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'DESTINATAIRE_ABSENT' })
    expect(transport.sends).toHaveLength(0)
  })

  it('should send to the contact e-mail of a phone account when it is the only address', async () => {
    await abonneRappels({ emailTemporaire: true, emailContact: 'contact@exemple.test' })
    const ligne = await poser('2026-12-12T08:00:00.000Z')

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'))

    expect(apres.statut).toBe('envoye')
    expect(transport.dernier.to).toBe('contact@exemple.test')
  })

  it('should cancel a grace line whose subscription became a trial (RAPPEL_PERIME)', async () => {
    const { abonnement } = await abonneRappels()
    const ligne = await poser('2026-12-12T08:00:00.000Z')
    await db.update(abonnements).set({ origine: 'essai' }).where(eq(abonnements.id, abonnement.id))

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'))

    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'RAPPEL_PERIME' })
    expect(transport.sends).toHaveLength(0)
  })

  it('should send the nominal G1: HTML and text, 11 and 18 December, renewal link on the last paid period (3), no unsubscribe, no amount', async () => {
    const { pro } = await abonneRappels({ periode: 3 })
    const ligne = await poser('2026-12-12T08:00:00.000Z')

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'))

    expect(apres).toMatchObject({ statut: 'envoye', erreurCode: null, categorie: 'transactionnel' })
    expect(transport.sends).toHaveLength(1)
    const message = transport.dernier
    const texte = espaces(message.text)
    expect(message.to).toBe(pro.user.email)
    expect(message.subject).toBe('Votre abonnement est arrivé à échéance')
    expect(message.html).toBeTruthy()
    expect(texte).toContain('11 décembre 2026')
    expect(texte).toContain('18 décembre 2026 inclus')
    expect(texte).toContain('/studio/compte?periode=3#abonnement')
    expect(message.headers?.['List-Unsubscribe']).toBeUndefined()
    expect(message.headers?.['List-Unsubscribe-Post']).toBeUndefined()
    expect(message.text).not.toMatch(/FCFA|XAF|€|KPAY|tx_/)
  })

  it('should fall back on the shortest period (1) in the link when the subscription has no payment behind it (offered days)', async () => {
    await abonneRappels({ origine: 'offert' })
    const ligne = await poser('2026-12-12T08:00:00.000Z')

    const { transport } = await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'))

    expect(transport.dernier.text).toContain('/studio/compte?periode=1#abonnement')
  })

  it('should send G7 as « last day » with the demain wording', async () => {
    await abonneRappels({ periode: 3 })
    const ligne = await poser('2026-12-18T08:00:00.000Z')

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-18T08:01:00.000Z'))

    expect(apres.statut).toBe('envoye')
    expect(transport.dernier.subject).toBe('Dernier jour de votre période de grâce')
    expect(transport.dernier.text).toContain('Demain, votre vitrine reviendra au plan gratuit.')
  })

  it('should not resend a line already sent when the pipeline replays it (one e-mail, whatever the number of passes)', async () => {
    await abonneRappels()
    const ligne = await poser('2026-12-12T08:00:00.000Z')
    const transport = new RecordingTransport()

    await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'), transport)
    await traiter(ligne.id, utc('2026-12-12T08:02:00.000Z'), transport)

    expect(transport.sends).toHaveLength(1)
  })
})

describe('revalidation du constat de fin d\'abonnement (CA-R35)', () => {
  it('should send the nominal notice on the 19th: « revenue au plan gratuit », nothing is deleted, renewal link, no unsubscribe', async () => {
    const { pro } = await abonneRappels({ periode: 3 })
    const ligne = await poser('2026-12-19T08:00:00.000Z', TYPE_CONSTAT)

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-19T08:01:00.000Z'))

    expect(apres).toMatchObject({ statut: 'envoye', erreurCode: null, categorie: 'transactionnel' })
    const message = transport.dernier
    const texte = espaces(message.text)
    expect(message.to).toBe(pro.user.email)
    expect(message.subject).toBe('Votre abonnement est terminé')
    expect(message.html).toBeTruthy()
    expect(texte).toContain('revenue au plan gratuit')
    expect(texte.toLowerCase()).toMatch(/rien n['’]est supprimé/)
    expect(texte).toContain('18 décembre 2026')
    expect(texte).toContain('/studio/compte?periode=3#abonnement')
    expect(message.headers?.['List-Unsubscribe']).toBeUndefined()
  })

  it('should send the notice without any mention of a grace period when there is none (G = 0)', async () => {
    const { pro } = await abonneRappels()
    await fixerGrace(0, pro.user.id)
    const ligne = await poser('2026-12-12T08:00:00.000Z', TYPE_CONSTAT)

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-12T08:01:00.000Z'))

    expect(apres.statut).toBe('envoye')
    expect(transport.dernier.text).not.toContain('période de grâce')
    expect(espaces(transport.dernier.text)).toContain('11 décembre 2026')
  })

  it('should cancel the notice with ABONNEMENT_RENOUVELE once the subscription was renewed by a payment (real extension)', async () => {
    const { pro } = await abonneRappels()
    const ligne = await poser('2026-12-19T08:00:00.000Z', TYPE_CONSTAT)
    await prolongerParPaiement(pro.user.id, utc('2026-12-19T08:10:00.000Z'))

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-19T08:11:00.000Z'))

    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'ABONNEMENT_RENOUVELE' })
    expect(transport.sends).toHaveLength(0)
  })

  it('should cancel the notice with ABONNEMENT_RENOUVELE once days were offered', async () => {
    const { pro } = await abonneRappels()
    const ligne = await poser('2026-12-19T08:00:00.000Z', TYPE_CONSTAT)
    await offrirParAdmin(pro.user.id, 30, utc('2026-12-19T08:10:00.000Z'))

    const { ligne: apres } = await traiter(ligne.id, utc('2026-12-19T08:11:00.000Z'))

    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'ABONNEMENT_RENOUVELE' })
  })

  it('should cancel the notice with RAPPEL_PERIME when it is sent more than 3 days after its planned instant, and send it at exactly 3 days', async () => {
    const tardive = await abonneRappels()
    const limite = await abonneRappels()
    await planifier('2026-12-19T08:00:00.000Z')
    const deTardive = (await lireOutbox({ entiteId: tardive.abonnement.id, type: TYPE_CONSTAT }))[0]!
    const deLimite = (await lireOutbox({ entiteId: limite.abonnement.id, type: TYPE_CONSTAT }))[0]!

    const tard = await traiter(deTardive.id, utc('2026-12-22T08:00:01.000Z'))
    const pile = await traiter(deLimite.id, utc('2026-12-22T08:00:00.000Z'))

    expect(tard.ligne).toMatchObject({ statut: 'annule', erreurCode: 'RAPPEL_PERIME' })
    expect(tard.transport.sends).toHaveLength(0)
    expect(pile.ligne.statut).toBe('envoye')
  })

  it('should leave the notice waiting before its hour (nothing leaves), and cancel it with RAPPEL_PERIME if it were claimed before the end of the grace', async () => {
    await abonneRappels()
    const ligne = await poser('2026-12-19T08:00:00.000Z', TYPE_CONSTAT)

    const enAvance = await traiter(ligne.id, utc('2026-12-18T22:00:00.000Z'))
    // Ligne rendue éligible plus tôt par l'état de départ (échéance de reprise avancée) : la revalidation, seule, doit la refuser.
    await db.update(emailsTransactionnels).set({ prochaineTentative: utc('2026-12-18T21:00:00.000Z') }).where(eq(emailsTransactionnels.id, ligne.id))
    const reclamee = await traiter(ligne.id, utc('2026-12-18T22:00:00.000Z'))

    expect(enAvance.ligne).toMatchObject({ statut: 'en_attente', tentatives: 0 })
    expect(enAvance.transport.sends).toHaveLength(0)
    expect(reclamee.ligne).toMatchObject({ statut: 'annule', erreurCode: 'RAPPEL_PERIME' })
    expect(reclamee.transport.sends).toHaveLength(0)
  })

  it('should cancel the notice with RAPPEL_PERIME when the grace was lengthened after it was planned (the end is not reached any more)', async () => {
    const { pro } = await abonneRappels()
    const ligne = await poser('2026-12-19T08:00:00.000Z', TYPE_CONSTAT)
    await fixerGrace(10, pro.user.id)

    const { ligne: apres, transport } = await traiter(ligne.id, utc('2026-12-19T08:01:00.000Z'))

    expect(apres).toMatchObject({ statut: 'annule', erreurCode: 'RAPPEL_PERIME' })
    expect(transport.sends).toHaveLength(0)
  })

  it('should cancel with ENTITE_INTROUVABLE when the subscription is gone, and with DESTINATAIRE_ABSENT when the address was removed', async () => {
    const gone = await abonneRappels()
    const sansAdresse = await abonneRappels({ emailTemporaire: true, emailContact: 'contact@exemple.test' })
    await planifier('2026-12-19T08:00:00.000Z')
    const lignes = await lireOutbox({ type: TYPE_CONSTAT })
    const deGone = lignes.find((l) => l.entiteId === gone.abonnement.id)!
    const deSans = lignes.find((l) => l.entiteId === sansAdresse.abonnement.id)!
    await db.delete(abonnements).where(eq(abonnements.id, gone.abonnement.id))
    await db.update(vitrines).set({ emailContact: null }).where(eq(vitrines.userId, sansAdresse.pro.user.id))

    const supprime = await traiter(deGone.id, utc('2026-12-19T08:05:00.000Z'))
    const retire = await traiter(deSans.id, utc('2026-12-19T08:05:00.000Z'))

    expect(supprime.ligne).toMatchObject({ statut: 'annule', erreurCode: 'ENTITE_INTROUVABLE' })
    expect(retire.ligne).toMatchObject({ statut: 'annule', erreurCode: 'DESTINATAIRE_ABSENT' })
  })

  it('should not resend the notice once sent: the line is unique per due date, replays add nothing', async () => {
    await abonneRappels()
    const ligne = await poser('2026-12-19T08:00:00.000Z', TYPE_CONSTAT)
    const transport = new RecordingTransport()

    await traiter(ligne.id, utc('2026-12-19T08:01:00.000Z'), transport)
    await planifier('2026-12-20T08:00:00.000Z')
    await planifier('2026-12-21T08:00:00.000Z')

    expect(transport.sends).toHaveLength(1)
    expect(await occurrencesDe(TYPE_CONSTAT)).toEqual([FIN()])
  })
})

// =============================================================================================
// CA-R40, R41 : pas de plafond relationnel (e-mails de service)
// =============================================================================================

describe('plafond relationnel hebdomadaire (CA-R40, R41)', () => {
  it('should send G1 and the notice even when the weekly summary already left the same week (service messages are never capped)', async () => {
    const { pro } = await abonneRappels({ emailHebdo: true })
    // 12 décembre = samedi (semaine ISO du 7) ; 19 décembre = samedi (semaine du 14).
    await insererOutbox({
      type: 'utilisateur_resume_hebdo', entiteType: 'utilisateur', entiteId: pro.user.id, occurrence: '2026-W50', statut: 'envoye',
      envoyeLe: utc('2026-12-07T08:30:00.000Z'), createdAt: utc('2026-12-07T08:30:00.000Z'),
    })
    await insererOutbox({
      type: 'utilisateur_resume_hebdo', entiteType: 'utilisateur', entiteId: pro.user.id, occurrence: '2026-W51', statut: 'envoye',
      envoyeLe: utc('2026-12-14T08:30:00.000Z'), createdAt: utc('2026-12-14T08:30:00.000Z'),
    })
    const g1 = await poser('2026-12-12T08:00:00.000Z')
    const fin = await poser('2026-12-19T08:00:00.000Z', TYPE_CONSTAT)

    const premier = await traiter(g1.id, utc('2026-12-12T08:01:00.000Z'))
    const second = await traiter(fin.id, utc('2026-12-19T08:01:00.000Z'))

    expect(premier.ligne).toMatchObject({ statut: 'envoye', erreurCode: null })
    expect(second.ligne).toMatchObject({ statut: 'envoye', erreurCode: null })
  })

  it('should send G1 even when a relational e-mail is still waiting the same week (it is not counted)', async () => {
    const { pro } = await abonneRappels({ emailHebdo: true })
    await insererOutbox({
      type: 'utilisateur_resume_hebdo', entiteType: 'utilisateur', entiteId: pro.user.id, occurrence: '2026-W50', statut: 'en_attente',
      createdAt: utc('2026-12-12T07:00:00.000Z'),
    })
    const g1 = await poser('2026-12-12T08:00:00.000Z')

    const { ligne } = await traiter(g1.id, utc('2026-12-12T08:01:00.000Z'))

    expect(ligne.statut).toBe('envoye')
  })

  it('should not stop the weekly summary of the same week once G1 left (a transactional line is not a relational one)', async () => {
    // Fin payée le 13 décembre : G1 le lundi 14 décembre à 9 h locale, jour du résumé hebdomadaire (8 h locale, rattrapage de 6 h).
    const { pro } = await abonneRappels({ expire: new Date('2026-12-13T23:00:00.000Z'), emailHebdo: false })
    const g1 = await poser('2026-12-14T08:00:00.000Z')
    const envoye = await traiter(g1.id, utc('2026-12-14T08:01:00.000Z'))
    await db.update(users).set({ email_hebdo: true }).where(eq(users.id, pro.user.id))

    const resultat = await planifier('2026-12-14T08:05:00.000Z')
    const resumes = await lireOutbox({ entiteId: pro.user.id, type: 'utilisateur_resume_hebdo' })

    expect(envoye.ligne.statut).toBe('envoye')
    expect(resultat.resumes).toBe(1)
    expect(resumes).toHaveLength(1)
    const { ligne: resume } = await traiter(resumes[0]!.id, utc('2026-12-14T08:06:00.000Z'))
    expect(resume.erreurCode).not.toBe('PLAFOND_RELATIONNEL')
  })
})

// =============================================================================================
// Résultat du planificateur : forme des compteurs (CA-R10, R15)
// =============================================================================================

describe('compteurs du planificateur', () => {
  it('should expose `rappelsGrace` and `constatsAbonnement` next to the existing counters', async () => {
    await abonneRappels()

    const resultat = await planifier('2026-12-12T08:00:00.000Z')

    expect(Object.keys(resultat).sort()).toEqual(['constatsAbonnement', 'fuseauxInvalides', 'rappelsAbonnement', 'rappelsGrace', 'rappelsJour', 'resumes'])
    expect(resultat).toMatchObject({ resumes: 0, rappelsJour: 0, rappelsAbonnement: 0, rappelsGrace: 1, constatsAbonnement: 0, fuseauxInvalides: 0 })
  })

  it('should log only numbers when it plans grace lines (no address, no first name, no time zone)', async () => {
    journaux = espionnerJournaux()
    const { pro } = await abonneRappels({ prenom: 'Prenomsecret' })

    await planifier('2026-12-12T08:00:00.000Z')

    expect(journaux.contenu()).toContain('1 rappel(s) de grâce')
    expect(journaux.contenu()).not.toContain(pro.user.email)
    expect(journaux.contenu()).not.toContain('Prenomsecret')
    expect(journaux.contenu()).not.toContain('Africa/Douala')
  })
})
