import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../server/utils/db'
import { redis } from '../../server/utils/redis'
import { vitrines } from '../../shared/db/schema'
import type { StudioExplorerDTO } from '../../shared/dto/explorer'
import { EXPLORER_COMPTEURS_CLE } from '../../shared/explorer'
import { schemaOnboardingEtape, schemaOnboardingTerminer } from '../../shared/schemas/onboarding'
import { schemaVitrineCreate } from '../../shared/schemas/vitrine'
import { IDENTITE_DEMO } from '../unit/support/ia-fixtures'
import { installerIdentiteDeTest, retirerIdentiteDeTest } from './support/acces-comptes'
import { createSession, createUser, insertMediaRow } from './support/fabriques'
import { definirModeFaux, iaFaux, iaGenerations, onboardingService, reinitialiserIa } from './support/ia'
import { fermerFileFond, viderFileFond } from './support/seo-ia'
import { vitrinesService } from './support/modules'
import { appelerExplorer, viderCompteurs } from './explorer-api-support'
import { appelerStudio, creerCompteExplorer, ligneVitrine, TOLERANCE_MS } from './explorer-studio-support'
import type { CompteStudio } from './explorer-studio-support'

// Explorer, studio : le rattachement NORMALISÉ (métier de la taxonomie, ville de la liste) est tenu à jour par le serveur à chaque écriture du texte
// libre (`metier`, `ville`, `pays`) et posé à la création. Le texte libre reste la saisie affichée ; le rattachement ne sert qu'à Explorer.
// Règle : jamais de devinette. Un texte qui ne correspond EXACTEMENT (casse, accents, espaces ignorés) à aucun libellé ou synonyme de métier de
// niveau 3 actif ne détache pas un rattachement choisi par le professionnel.

beforeAll(installerIdentiteDeTest)
afterAll(async () => {
  retirerIdentiteDeTest()
  await fermerFileFond()
})
beforeEach(async () => {
  await viderCompteurs()
  await reinitialiserIa()
  await viderFileFond()
})
afterEach(() => {
  vi.restoreAllMocks()
})

async function enregistrer(compte: CompteStudio, corps: Record<string, unknown>) {
  const reponse = await appelerStudio(compte, 'PUT', 'vitrine', { corps })
  expect(reponse.status, `PUT /api/studio/vitrine : ${reponse.code ?? ''}`).toBe(200)
  return reponse
}

async function etat(compte: CompteStudio): Promise<StudioExplorerDTO> {
  return ((await appelerStudio(compte, 'GET', 'explorer')).corps as { explorer: StudioExplorerDTO }).explorer
}

describe('rapprochement de la ville à l’enregistrement du profil', () => {
  it('should attach « yaoundé » typed with spaces and accents to the city of Yaoundé and report it recognised (I13)', async () => {
    const compte = await creerCompteExplorer({ ville: 'Douala', villeId: 'ville-cm-douala' })
    await redis.set(EXPLORER_COMPTEURS_CLE, 'cache-perime')

    await enregistrer(compte, { pays: 'CM', ville: '  yaoundé ' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerVilleId).toBe('ville-cm-yaounde')
    expect(await etat(compte)).toMatchObject({ villeReconnue: 'Yaoundé', visible: true })
    expect(await redis.get(EXPLORER_COMPTEURS_CLE)).toBeNull()
  })

  it('should detach the city (NULL) when a city of ANOTHER country is typed: « Dakar » in Cameroon (I13)', async () => {
    const compte = await creerCompteExplorer({ ville: 'Douala', villeId: 'ville-cm-douala' })

    await enregistrer(compte, { pays: 'CM', ville: 'Dakar' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerVilleId).toBeNull()
    expect(await etat(compte)).toMatchObject({ villeReconnue: null, visible: true })
  })

  it('should re-match the city when only the country changes from CM to SN: « Saint Louis » becomes Saint-Louis of Senegal (I13)', async () => {
    const compte = await creerCompteExplorer({ ville: 'Saint Louis', pays: 'CM', villeId: null })
    expect((await ligneVitrine(compte.vitrine.id)).explorerVilleId).toBeNull()

    await enregistrer(compte, { pays: 'SN' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerVilleId).toBe('ville-sn-saint-louis')
    expect(await etat(compte)).toMatchObject({ villeReconnue: 'Saint-Louis' })
  })

  it('should re-match the city when country and city are sent together (I13)', async () => {
    const compte = await creerCompteExplorer({ ville: 'Douala', villeId: 'ville-cm-douala' })

    await enregistrer(compte, { pays: 'SN', ville: 'Saint Louis' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerVilleId).toBe('ville-sn-saint-louis')
  })

  it('should leave a city the list does not know unattached yet visible, listed with its country and its text (I13)', async () => {
    const compte = await creerCompteExplorer({ ville: 'Douala', villeId: 'ville-cm-douala', username: 'pro-nkongsamba' })

    await enregistrer(compte, { pays: 'CM', ville: 'Nkongsamba' })

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(ligne.explorerVilleId).toBeNull()
    expect(ligne.ville).toBe('Nkongsamba')
    expect(await etat(compte)).toMatchObject({ villeReconnue: null, visible: true, manques: [] })
    const pays = (await appelerExplorer('lieux-pays', { pays: 'cm' })).corps as { vitrines: Array<{ username: string, ville: string | null }> }
    expect(pays.vitrines).toContainEqual(expect.objectContaining({ username: 'pro-nkongsamba', ville: 'Nkongsamba' }))
  })

  it('should not touch the city attachment when the profile edit does not involve city, country or métier (I13)', async () => {
    const compte = await creerCompteExplorer({ ville: 'Douala', villeId: 'ville-cm-douala' })

    await enregistrer(compte, { accroche: 'Une accroche réécrite, claire et chaleureuse.' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerVilleId).toBe('ville-cm-douala')
  })
})

describe('rapprochement du métier à l’enregistrement du profil', () => {
  it('should follow the text to another métier of the list: « Avocat » becomes « Notaire » (I14)', async () => {
    const compte = await creerCompteExplorer({ metierId: 'cat-avocat', metier: 'Avocat' })

    await enregistrer(compte, { metier: 'Notaire' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerMetierId).toBe('cat-notaire')
    expect(await etat(compte)).toMatchObject({ metier: { id: 'cat-notaire', libelle: 'Notaire' } })
  })

  it('should KEEP the attachment when the new text matches no métier exactly: « Juriste d’affaires » (I14, never a guess)', async () => {
    const compte = await creerCompteExplorer({ metierId: 'cat-avocat', metier: 'Avocat' })

    await enregistrer(compte, { metier: 'Juriste d’affaires' })

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(ligne.explorerMetierId).toBe('cat-avocat')
    expect(ligne.metier).toBe('Juriste d’affaires')
  })

  it('should attach a vitrine without attachment when its text becomes exactly a métier: « Dentiste » (I14)', async () => {
    const compte = await creerCompteExplorer({ metierId: null, metier: 'Chirurgien' })

    await enregistrer(compte, { metier: 'Dentiste' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerMetierId).toBe('cat-dentiste')
  })

  it('should match through a synonym, accents and case ignored: « KINÉ » (I14)', async () => {
    const compte = await creerCompteExplorer({ metierId: null, metier: 'Praticien' })

    await enregistrer(compte, { metier: ' KINÉ ' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerMetierId).toBe('cat-kinesitherapeute')
  })

  it('should keep a métier chosen explicitly in the studio when the profile is saved with a different text (I14)', async () => {
    const compte = await creerCompteExplorer({ metierId: null, metier: 'Praticien' })
    const choix = await appelerStudio(compte, 'PUT', 'explorer/metier', { corps: { metierId: 'cat-notaire' } })
    expect(choix.status).toBe(200)

    await enregistrer(compte, { metier: 'Conseil en patrimoine' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerMetierId).toBe('cat-notaire')
  })

  it('should not change the attachment when the text only changes its case or spacing (I14)', async () => {
    const compte = await creerCompteExplorer({ metierId: 'cat-avocat', metier: 'Avocat' })

    await enregistrer(compte, { metier: '  AVOCAT ' })

    expect((await ligneVitrine(compte.vitrine.id)).explorerMetierId).toBe('cat-avocat')
  })

  it('should list the vitrine in the category page of the new métier right after the save (I14)', async () => {
    const compte = await creerCompteExplorer({ metierId: null, metier: 'Praticien', username: 'pro-devenu-dentiste' })

    await enregistrer(compte, { metier: 'Dentiste' })

    const page = await appelerExplorer('categories', { slug: 'dentiste' })
    expect(page.status).toBe(200)
    expect((page.corps as { vitrines: Array<{ username: string }> }).vitrines.map((c) => c.username)).toEqual(['pro-devenu-dentiste'])
  })
})

describe('rattachement et ouverture à la création de la vitrine', () => {
  it('should attach the métier and open the vitrine by default when createVitrine runs, without any explicit decision (I15)', async () => {
    const { createVitrine } = await vitrinesService()
    const user = await createUser()
    const avant = Date.now()

    const creee = await createVitrine(user.id, schemaVitrineCreate.parse({ titre: 'dr', prenom: 'Awa', nom: 'Mbarga', metier: 'Dentiste', username: 'dr-awa' }))

    const ligne = await ligneVitrine(creee.vitrine.id)
    expect(ligne.explorerMetierId).toBe('cat-dentiste')
    expect(ligne.explorerVilleId).toBeNull()
    expect(ligne.explorerOuvertLe).toBeInstanceOf(Date)
    expect(ligne.explorerOuvertLe!.getTime()).toBeGreaterThanOrEqual(avant - TOLERANCE_MS)
    expect(ligne.explorerOuvertLe!.getTime()).toBeLessThanOrEqual(Date.now() + TOLERANCE_MS)
    expect(ligne.explorerChoisiLe).toBeNull()
    expect(ligne.explorerAvisVuLe).toBeNull()
    expect(ligne.explorerExcluLe).toBeNull()
  })

  it('should open the vitrine by default even when the métier typed matches nothing in the list, with no attachment (I15, rule D2)', async () => {
    const { createVitrine } = await vitrinesService()
    const user = await createUser()

    const creee = await createVitrine(user.id, schemaVitrineCreate.parse({ titre: 'dr', prenom: 'Awa', nom: 'Mbarga', metier: 'Cardiologue interventionnel', username: 'dr-awa-2' }))

    const ligne = await ligneVitrine(creee.vitrine.id)
    expect(ligne.explorerMetierId).toBeNull()
    expect(ligne.explorerOuvertLe).toBeInstanceOf(Date)
    expect(ligne.explorerChoisiLe).toBeNull()
  })

  async function parcoursInscription(identite: Record<string, unknown>) {
    const user = await createUser()
    const media = await insertMediaRow(user.id)
    const { saveEtape, generer, terminer } = await onboardingService()
    await saveEtape(user.id, schemaOnboardingEtape.parse({ etape: 1, ...IDENTITE_DEMO, ...identite }))
    await saveEtape(user.id, schemaOnboardingEtape.parse({ etape: 2, photoMediaId: media.id }))
    const { executeGeneration } = await iaGenerations()
    await definirModeFaux('normal')
    const { generation } = await generer(user.id)
    const { creerFauxProvider } = await iaFaux()
    await executeGeneration(generation.id, { provider: creerFauxProvider(), now: Date.now, sleep: async () => undefined })
    await saveEtape(user.id, schemaOnboardingEtape.parse({ etape: 3, accrocheIndex: 1, presentation: 'Texte modifié par le professionnel.', servicesActifs: [true, false, true] }))
    const avant = Date.now()
    const resultat = await terminer(user.id, schemaOnboardingTerminer.parse({ username: `pro-${randomUUID().slice(0, 8)}`, palette: 'sauge' }))
    const [ligne] = await db.select().from(vitrines).where(eq(vitrines.userId, user.id))
    const session = await createSession(user.id)
    return { user, session, resultat, ligne: ligne!, avant }
  }

  it('should attach métier and city and open the vitrine by default when the sign-up ends: « Dentiste », « Douala », CM (I15)', async () => {
    const { resultat, ligne, avant, user, session } = await parcoursInscription({ metier: 'Dentiste', ville: 'Douala', pays: 'CM' })

    expect(resultat).toMatchObject({ creee: true })
    expect(ligne.explorerMetierId).toBe('cat-dentiste')
    expect(ligne.explorerVilleId).toBe('ville-cm-douala')
    expect(ligne.explorerOuvertLe).toBeInstanceOf(Date)
    expect(ligne.explorerOuvertLe!.getTime()).toBeGreaterThanOrEqual(avant - TOLERANCE_MS)
    expect(ligne.explorerOuvertLe!.getTime()).toBeLessThanOrEqual(Date.now() + TOLERANCE_MS)
    expect(ligne.explorerChoisiLe).toBeNull()
    expect(ligne.explorerAvisVuLe).toBeNull()
    // Complète (photo, accroche, service actif, publiée) : la vitrine est visible, et le professionnel a un avis à voir.
    const lu = await appelerStudio({ user: { id: user.id }, session: { id: session.id } }, 'GET', 'explorer')
    expect(lu.corps).toMatchObject({ explorer: { interrupteur: true, visible: true, manques: [], avisAVoir: true } })
  })

  it('should open the vitrine by default at the end of the sign-up even when métier and city match nothing in the lists (I15, rule D2)', async () => {
    const { ligne } = await parcoursInscription({ metier: 'Cardiologue interventionnel', ville: 'Nkongsamba', pays: 'CM' })

    expect(ligne.explorerMetierId).toBeNull()
    expect(ligne.explorerVilleId).toBeNull()
    expect(ligne.explorerOuvertLe).toBeInstanceOf(Date)
    expect(ligne.explorerChoisiLe).toBeNull()
  })
})
