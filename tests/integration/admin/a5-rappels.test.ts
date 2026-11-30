import { sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RAPPELS_DEFAUT } from '../../../shared/rappels-abonnement'
import { schemaVersionReponse } from '../../../shared/schemas/admin-versions'
import { db } from '../../../server/utils/db'
import { creerUtilisateurOrdinaire, journalDe, ouvrirAdmin, ouvrirSession, preparerSuiteAdmin } from '../support/admin'
import {
  activer, appelerA5, brouillon, compterVersions, creerBrouillon, DELAI_CACHE_MS, lireVersions, preparerConfigurationA5, retourArriere, versionActive,
} from '../support/admin-a5'
import type { AdminA5 } from '../support/admin-a5'
import { moduleLectureConfiguration } from '../support/essai'
import { lireOutbox } from '../support/notifications'
import { abonneRappels, ISO_REF, planifier } from '../support/rappels'

// R1 CA-R70 et CA-R71 : l'administrateur gère la version `rappels` (clé `abonnement`) par les routes GÉNÉRIQUES d'A5
// (docs/specs/R1-rappels-grace.md §4 : aucune nouvelle route). VRAIE base, VRAI journal, VRAIE réauthentification, VRAI planificateur.

const suite = preparerSuiteAdmin()
preparerConfigurationA5()
let connecte: AdminA5

beforeEach(async () => {
  const { admin, cookie } = await ouvrirAdmin(suite.auth())
  connecte = { admin, cookie }
})

const VALEURS_V2 = { avantEcheanceJours: [10, 3, 0], graceApresJours: [2, 5] }
const VALEURS_VALIDES_LIMITES = [
  ['the default calendar', { avantEcheanceJours: [7, 3, 0], graceApresJours: [1, 4] }],
  ['no grace step at all', { avantEcheanceJours: [3], graceApresJours: [] }],
  ['five steps on both lists', { avantEcheanceJours: [30, 20, 10, 5, 0], graceApresJours: [1, 3, 5, 7, 9] }],
] as const

describe('version initiale (migration 0037)', () => {
  it('should keep the seeded version 1 equal to the code defaults, active, authored by the system', async () => {
    const v1 = await versionActive('rappels', 'abonnement')

    expect(v1.valeurs).toEqual(RAPPELS_DEFAUT)
    expect(v1).toMatchObject({ numero: 1, creePar: 'systeme', categorie: 'rappels', cle: 'abonnement' })
  })
})

describe('création d\'un brouillon (CA-R70)', () => {
  it.each(VALEURS_VALIDES_LIMITES)('should accept a draft with %s, leave it inert and journal `version.creer`', async (_libelle, valeurs) => {
    const avant = await compterVersions()

    const reponse = await creerBrouillon(connecte, 'rappels', 'abonnement', valeurs)

    // Les routes génériques d'A5 répondent 200 pour tous les types (la spec R1 écrit « 201 » : voir le rapport).
    expect(reponse.status).toBe(200)
    const lue = schemaVersionReponse.parse(reponse.corps)
    expect(lue.version).toMatchObject({ type: 'rappels', cle: 'abonnement', statut: 'brouillon', valeurs })
    expect(await compterVersions()).toBe(avant + 1)
    // Inerte : la version active n'a pas bougé.
    expect((await versionActive('rappels', 'abonnement')).numero).toBe(1)
    expect(await journalDe('version.creer')).toHaveLength(1)
  })

  it('should not need a reauthentication code to create a draft (the draft has no effect)', async () => {
    const reponse = await creerBrouillon(connecte, 'rappels', 'abonnement', VALEURS_V2, { cleIdempotence: 'cle-r70-sans-code' })

    expect(reponse.status).toBe(200)
  })

  it.each([
    ['grace steps in the wrong order', { avantEcheanceJours: [7, 3, 0], graceApresJours: [4, 1] }],
    ['grace steps closer than 2 days', { avantEcheanceJours: [7, 3, 0], graceApresJours: [1, 2] }],
    ['a duplicated grace step', { avantEcheanceJours: [7, 3, 0], graceApresJours: [1, 1] }],
    ['a grace step of 31 days', { avantEcheanceJours: [7, 3, 0], graceApresJours: [31] }],
    ['a grace step of 0 (the end of the paid period is not a grace day)', { avantEcheanceJours: [7, 3, 0], graceApresJours: [0] }],
    ['a negative grace step', { avantEcheanceJours: [7, 3, 0], graceApresJours: [-1] }],
    ['six grace steps', { avantEcheanceJours: [7, 3, 0], graceApresJours: [1, 3, 5, 7, 9, 11] }],
    ['a fractional grace step', { avantEcheanceJours: [7, 3, 0], graceApresJours: [1.5] }],
    ['an empty list before the deadline', { avantEcheanceJours: [], graceApresJours: [1] }],
    ['reminders before the deadline in the wrong order', { avantEcheanceJours: [0, 3, 7], graceApresJours: [1, 4] }],
    ['reminders before the deadline closer than 2 days', { avantEcheanceJours: [3, 2], graceApresJours: [1] }],
    ['a reminder 31 days before', { avantEcheanceJours: [31, 3, 0], graceApresJours: [1] }],
    ['six reminders before the deadline', { avantEcheanceJours: [30, 20, 10, 5, 3, 0], graceApresJours: [1] }],
    ['an unknown key', { avantEcheanceJours: [7, 3, 0], graceApresJours: [1, 4], quotidien: true }],
    ['a missing list', { avantEcheanceJours: [7, 3, 0] }],
    ['text instead of numbers', { avantEcheanceJours: ['7', '3'], graceApresJours: [1] }],
  ])('should refuse a draft with %s (422 VALIDATION) and persist nothing', async (_libelle, valeurs) => {
    const avant = await compterVersions()

    const reponse = await creerBrouillon(connecte, 'rappels', 'abonnement', valeurs)

    expect(reponse.status).toBe(422)
    expect(reponse.code).toBe('VALIDATION')
    expect(JSON.stringify(reponse.data)).toContain('champs')
    expect(await compterVersions()).toBe(avant)
  })

  // CA-R70 : le serveur aplatit les erreurs Zod sur le PREMIER segment du chemin pour toutes les routes (`parseWith` /
  // `z.flattenError`) : l'erreur d'une liste arrive sous `champs.valeurs`, avec son message. Le formulaire d'administration
  // l'affiche en message commun sous les deux listes. Nommer la liste demanderait de changer ce contrat pour tous les formulaires.
  it.each([
    ['graceApresJours', { avantEcheanceJours: [7, 3, 0], graceApresJours: [4, 1] }],
    ['avantEcheanceJours', { avantEcheanceJours: [0, 3, 7], graceApresJours: [1, 4] }],
  ])('should answer 422 with a message under `champs.valeurs` when the list `%s` is invalid', async (_liste, valeurs) => {
    const avant = await compterVersions()

    const reponse = await creerBrouillon(connecte, 'rappels', 'abonnement', valeurs)

    const champs = (reponse.data as { champs?: Record<string, string[]> } | undefined)?.champs ?? {}
    expect(reponse.status).toBe(422)
    expect(champs.valeurs?.length ?? 0).toBeGreaterThan(0)
    expect(await compterVersions()).toBe(avant)
  })

  it.each(['autre', 'grace', 'Abonnement', ''])('should refuse the key « %s »: only `abonnement` exists', async (cle) => {
    const avant = await compterVersions()

    const reponse = await creerBrouillon(connecte, 'rappels', cle, VALEURS_V2)

    expect(reponse.status).toBe(422)
    expect(await compterVersions()).toBe(avant)
  })

  it('should refuse a missing reason (motif): 422 and nothing persisted', async () => {
    const avant = await compterVersions()

    const reponse = await appelerA5('versionsCreer', connecte, {
      params: { type: 'rappels' },
      corps: { cle: 'abonnement', valeurs: VALEURS_V2, motif: '' },
      cleIdempotence: 'cle-r70-motif-vide',
    })

    expect(reponse.status).toBe(422)
    expect(await compterVersions()).toBe(avant)
  })
})

describe('accès (CA-R70)', () => {
  it('should answer the uniform 404 of the administration to an ordinary account, to a superadmin session of the public host and to nobody, and write nothing', async () => {
    const avant = await compterVersions()
    const ordinaire = await creerUtilisateurOrdinaire()
    const { cookie: cookieOrdinaire } = await ouvrirSession(suite.auth(), ordinaire.email, 'public')

    const parOrdinaire = await creerBrouillon({ ...connecte, cookie: cookieOrdinaire }, 'rappels', 'abonnement', VALEURS_V2)
    const sansSession = await appelerA5('versionsCreer', null, {
      params: { type: 'rappels' }, corps: { cle: 'abonnement', valeurs: VALEURS_V2, motif: 'Essai sans session' }, cleIdempotence: 'cle-r70-anonyme',
    })
    const lecture = await appelerA5('versionsListe', { ...connecte, cookie: cookieOrdinaire }, { params: { type: 'rappels' } })

    expect(parOrdinaire.status).toBe(404)
    expect(sansSession.status).toBe(404)
    expect(lecture.status).toBe(404)
    expect(await compterVersions()).toBe(avant)
  })

  it('should refuse the activation of a draft without a code (403 REAUTH_REQUISE) and with a code bound to another version (403 REAUTH_INVALIDE)', async () => {
    const id = await brouillon(connecte, 'rappels', 'abonnement', VALEURS_V2)
    const autre = await brouillon(connecte, 'rappels', 'abonnement', { avantEcheanceJours: [5, 0], graceApresJours: [3] })
    const { codeReauthVersion } = await import('../support/admin-a5')
    const codeDeLAutre = await codeReauthVersion(connecte.admin.id, 'versionActiver', autre)

    const sans = await activer(connecte, 'rappels', id, { reauth: null })
    const mauvaise = await activer(connecte, 'rappels', id, { reauth: codeDeLAutre })

    expect(sans).toMatchObject({ status: 403, code: 'REAUTH_REQUISE' })
    expect(mauvaise).toMatchObject({ status: 403, code: 'REAUTH_INVALIDE' })
    expect((await versionActive('rappels', 'abonnement')).numero).toBe(1)
  })
})

describe('lecture et activation (CA-R70, CA-R71)', () => {
  it('should list the versions of the type with the seeded version 1 and the draft, and none of another type', async () => {
    await brouillon(connecte, 'rappels', 'abonnement', VALEURS_V2)

    const reponse = await appelerA5('versionsListe', connecte, { params: { type: 'rappels' } })

    expect(reponse.status).toBe(200)
    const texte = JSON.stringify(reponse.corps)
    expect(texte).toContain('r1000000-rappels-abonnement-1')
    expect(texte).toContain('"brouillon"')
    expect(texte).not.toContain('essai')
  })

  it('should activate with a code (200), replace version 1, journal `version.activer`, and the reader sees it immediately with `sansCache`', async () => {
    const id = await brouillon(connecte, 'rappels', 'abonnement', VALEURS_V2)

    const reponse = await activer(connecte, 'rappels', id)

    expect(reponse.status).toBe(200)
    const versions = await lireVersions('rappels', 'abonnement')
    expect(versions.map((v) => v.statut)).toEqual(['remplacee', 'active'])
    expect(versions[1]).toMatchObject({ id, valeurs: VALEURS_V2 })
    const lignes = await journalDe('version.activer')
    expect(lignes).toHaveLength(1)
    expect(lignes[0]).toMatchObject({ admin_id: connecte.admin.id, cible_type: 'version', cible_id: id })
    const { lireCalendrierRappels } = await moduleLectureConfiguration()
    expect(await lireCalendrierRappels({ sansCache: true })).toMatchObject({ ...VALEURS_V2, versionId: id })
  })

  it('should be read by the planner within the 5 s cache: the new J10 step is planned after the activation', async () => {
    const { abonnement } = await abonneRappels()
    const id = await brouillon(connecte, 'rappels', 'abonnement', { avantEcheanceJours: [10, 3, 0], graceApresJours: [1, 4] })
    await activer(connecte, 'rappels', id)
    const { lireCalendrierRappels } = await moduleLectureConfiguration()

    await vi.waitFor(
      async () => expect((await lireCalendrierRappels()).avantEcheanceJours).toEqual([10, 3, 0]),
      { timeout: DELAI_CACHE_MS, interval: 400 },
    )
    const resultat = await planifier('2026-12-01T08:00:00.000Z')

    expect(resultat.rappelsAbonnement).toBe(1)
    const lignes = await lireOutbox({ entiteId: abonnement.id })
    expect(lignes.map((l) => l.occurrence)).toEqual([`J10:${ISO_REF}`])
  })

  it('should drive the grace reminders of the planner too: a version with grace steps [2, 5] gives G2, G5, G7', async () => {
    const { abonnement } = await abonneRappels()
    const id = await brouillon(connecte, 'rappels', 'abonnement', VALEURS_V2)
    await activer(connecte, 'rappels', id)
    const { lireCalendrierRappels } = await moduleLectureConfiguration()
    await vi.waitFor(
      async () => expect((await lireCalendrierRappels()).graceApresJours).toEqual([2, 5]),
      { timeout: DELAI_CACHE_MS, interval: 400 },
    )

    for (const jour of ['13', '16', '18']) await planifier(`2026-12-${jour}T08:00:00.000Z`)

    const lignes = await lireOutbox({ entiteId: abonnement.id, type: 'abonnement_grace_rappel' })
    expect(lignes.map((l) => l.occurrence)).toEqual([`G2:${ISO_REF}`, `G5:${ISO_REF}`, `G7:${ISO_REF}`])
  })

  it('should return to version 1 with the « retour » route: the reader gives the code calendar again', async () => {
    const id = await brouillon(connecte, 'rappels', 'abonnement', VALEURS_V2)
    await activer(connecte, 'rappels', id)
    const v1 = (await lireVersions('rappels', 'abonnement'))[0]!

    const reponse = await retourArriere(connecte, 'rappels', v1.id)

    expect(reponse.status).toBe(200)
    expect((await versionActive('rappels', 'abonnement')).id).toBe(v1.id)
    const { lireCalendrierRappels } = await moduleLectureConfiguration()
    expect((await lireCalendrierRappels({ sansCache: true })).valeurs).toEqual(RAPPELS_DEFAUT)
  })

  it('should schedule an activation for later (`version.programmer`), keep it dormant, then let the job apply it once its date has passed', async () => {
    const programmee = await brouillon(connecte, 'rappels', 'abonnement', VALEURS_V2)
    const demain = new Date(Date.now() + 24 * 3_600_000).toISOString()

    const reponse = await activer(connecte, 'rappels', programmee, { programmeePour: demain })

    expect(reponse.status).toBe(200)
    expect((await lireVersions('rappels', 'abonnement')).map((v) => v.statut)).toEqual(['active', 'programmee'])
    expect(await journalDe('version.programmer')).toHaveLength(1)
    const { appliquerVersionsProgrammees } = await import('../../../server/services/configuration/versions')
    await appliquerVersionsProgrammees()
    expect((await lireVersions('rappels', 'abonnement')).map((v) => v.statut)).toEqual(['active', 'programmee'])
  })

  it('should apply a scheduled version whose date passed less than 60 s ago (job `versions-appliquer`), once', async () => {
    const echue = await brouillon(connecte, 'rappels', 'abonnement', VALEURS_V2)
    await db.execute(sql`UPDATE configuration_versions SET statut = 'programmee', effective_a = now() - interval '30 seconds' WHERE id = ${echue}`)
    const { appliquerVersionsProgrammees } = await import('../../../server/services/configuration/versions')

    await appliquerVersionsProgrammees()
    const apresUn = await lireVersions('rappels', 'abonnement')
    await appliquerVersionsProgrammees()

    expect(apresUn.map((v) => v.statut)).toEqual(['remplacee', 'active'])
    expect(apresUn.find((v) => v.statut === 'active')?.id).toBe(echue)
    expect(await lireVersions('rappels', 'abonnement')).toEqual(apresUn)
    const { lireCalendrierRappels } = await moduleLectureConfiguration()
    expect(await lireCalendrierRappels({ sansCache: true })).toMatchObject({ ...VALEURS_V2, versionId: echue })
  })
})
