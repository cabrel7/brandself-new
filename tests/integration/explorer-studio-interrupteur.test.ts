import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { redis } from '../../server/utils/redis'
import { vitrines } from '../../shared/db/schema'
import type { PageProfessionnelsExplorerDTO, RechercheDTO, StudioExplorerDTO } from '../../shared/dto/explorer'
import { EXPLORER_COMPTEURS_CLE, EXPLORER_INTERRUPTEUR_FENETRE_SECONDES, EXPLORER_INTERRUPTEUR_LIMITE } from '../../shared/explorer'
import { installerIdentiteDeTest, instantane, retirerIdentiteDeTest } from './support/acces-comptes'
import { insertService } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'
import { appelerStudio, attendre, creerCompteExplorer, creerCompteSansVitrine, ligneVitrine, MS_PAR_JOUR, TOLERANCE_MS } from './explorer-studio-support'
import type { CompteStudio, IdentiteStudio } from './explorer-studio-support'

// Explorer, studio : l'interrupteur « Apparaître dans Explorer ». Décisions produit : une vitrine complète apparaît PAR DÉFAUT
// (`explorer_ouvert_le` posé à la création, `explorer_choisi_le` NULL = aucune décision explicite) ; le professionnel peut se retirer à tout
// moment ; `explorer_choisi_le` = date de sa DERNIÈRE décision explicite (oui comme non) ; une exclusion de l'administration l'emporte toujours.
// Handlers RÉELS, vraie base, vrai Redis : seule l'identité est simulée.

beforeAll(installerIdentiteDeTest)
afterAll(retirerIdentiteDeTest)
beforeEach(viderCompteurs)

const MOTIF = 'Contenu trompeur'

async function lire(compte: IdentiteStudio): Promise<StudioExplorerDTO> {
  const reponse = await appelerStudio(compte, 'GET', 'explorer')
  expect(reponse.status, `GET /api/studio/explorer : ${reponse.code ?? ''}`).toBe(200)
  return (reponse.corps as { explorer: StudioExplorerDTO }).explorer
}

async function basculer(compte: CompteStudio, actif: boolean) {
  return appelerStudio(compte, 'PUT', 'explorer', { corps: { actif } })
}

async function usernamesProfessionnels(): Promise<string[]> {
  return ((await appelerExplorer('professionnels')).corps as PageProfessionnelsExplorerDTO).vitrines.map((c) => c.username)
}

async function usernamesRecherche(q: string): Promise<string[]> {
  return ((await appelerExplorer('recherche', {}, { q })).corps as RechercheDTO).resultats.map((c) => c.username)
}

async function urlsSitemap(): Promise<string[]> {
  return ((await appelerExplorer('sitemap')).corps as { urls: Array<{ loc: string }> }).urls.map((u) => u.loc)
}

describe('GET /api/studio/explorer : lecture de l’état', () => {
  it('should answer 200 { explorer } with the full state of a complete vitrine opened by default, never cached (I1, I2)', async () => {
    const compte = await creerCompteExplorer()

    const reponse = await appelerStudio(compte, 'GET', 'explorer')

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(reponse.status).toBe(200)
    expect(reponse.entetes.cacheControl).toBe('no-store')
    expect(reponse.corps).toEqual({
      explorer: {
        interrupteur: true,
        visible: true,
        ouvertLe: ligne.explorerOuvertLe?.toISOString(),
        exclusion: null,
        manques: [],
        metier: { id: 'cat-cardiologue', libelle: 'Cardiologue', chemin: expect.stringContaining('Cardiologue') },
        villeReconnue: 'Douala',
        paysOuvert: true,
        avisAVoir: true,
      },
    })
    expect(ligne.explorerChoisiLe).toBeNull()
  })

  it('should list a complete vitrine never decided in /api/explorer/professionnels, and its state reads « switch on, visible, notice to see » (I2)', async () => {
    const compte = await creerCompteExplorer({ username: 'pro-par-defaut' })

    const etat = await lire(compte)

    expect(etat).toMatchObject({ interrupteur: true, visible: true, manques: [], avisAVoir: true })
    expect(await usernamesProfessionnels()).toEqual(['pro-par-defaut'])
  })

  it('should answer 401 without a session and 404 VITRINE_INTROUVABLE for an account without vitrine (I1)', async () => {
    const sansSession = await appelerStudio(null, 'GET', 'explorer')
    const sansVitrine = await appelerStudio(await creerCompteSansVitrine(), 'GET', 'explorer')

    expect(sansSession.status).toBe(401)
    expect(sansVitrine).toMatchObject({ status: 404, code: 'VITRINE_INTROUVABLE' })
  })

  it('should read the vitrine of the SESSION user only, never another one (I1, I10)', async () => {
    const a = await creerCompteExplorer({ username: 'pro-a', ville: 'Douala' })
    const b = await creerCompteExplorer({ username: 'pro-b', ouvertLe: null })

    expect(await lire(a)).toMatchObject({ interrupteur: true, visible: true })
    expect(await lire(b)).toMatchObject({ interrupteur: false, visible: false, ouvertLe: null })
  })
})

describe('PUT /api/studio/explorer {actif:false} : se retirer', () => {
  it('should close the vitrine, record the explicit decision, drop it from lists, search and sitemap at the next request, and flush the counters cache (I3)', async () => {
    const compte = await creerCompteExplorer({ username: 'pro-retire' })
    await creerVitrineExplorable({ username: 'pro-autre-1' })
    await creerVitrineExplorable({ username: 'pro-autre-2' })
    // 3 vitrines visibles : la page de la catégorie est indexable donc dans le sitemap.
    expect(await urlsSitemap()).toContain('/explorer/categories/cardiologue')
    expect(await usernamesProfessionnels()).toContain('pro-retire')
    expect(await usernamesRecherche('cardiologue')).toContain('pro-retire')
    await redis.set(EXPLORER_COMPTEURS_CLE, 'cache-perime')
    const avant = Date.now()

    const reponse = await basculer(compte, false)

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(reponse.status).toBe(200)
    expect(reponse.entetes.cacheControl).toBe('no-store')
    expect(reponse.corps).toMatchObject({ explorer: { interrupteur: false, visible: false, ouvertLe: null, avisAVoir: false } })
    expect(ligne.explorerOuvertLe).toBeNull()
    expect(ligne.explorerChoisiLe).toBeInstanceOf(Date)
    expect(ligne.explorerChoisiLe!.getTime()).toBeGreaterThanOrEqual(avant - TOLERANCE_MS)
    expect(ligne.explorerChoisiLe!.getTime()).toBeLessThanOrEqual(Date.now() + TOLERANCE_MS)
    expect(await redis.get(EXPLORER_COMPTEURS_CLE)).toBeNull()
    expect(await lire(compte)).toMatchObject({ interrupteur: false, visible: false, ouvertLe: null, avisAVoir: false })
    expect(await usernamesProfessionnels()).not.toContain('pro-retire')
    expect(await usernamesRecherche('cardiologue')).not.toContain('pro-retire')
    expect(await urlsSitemap()).not.toContain('/explorer/categories/cardiologue')
  })

  it('should stay closed after a service is created through the studio or the profile is edited: nothing reopens it by itself (I4)', async () => {
    const compte = await creerCompteExplorer({ service: false })
    await insertService(compte.vitrine.id, { actif: true })
    await basculer(compte, false)

    const service = await appelerStudio(compte, 'POST', 'services', { corps: { titre: 'Bilan complet', type: 'rdv', dureeMin: 30, tarif: 'gratuit' } })
    const profil = await appelerStudio(compte, 'PUT', 'vitrine', { corps: { accroche: 'Une nouvelle accroche, toujours aussi claire.' } })

    expect(service.status).toBe(201)
    expect(profil.status).toBe(200)
    expect(await lire(compte)).toMatchObject({ interrupteur: false, visible: false, ouvertLe: null })
    expect((await ligneVitrine(compte.vitrine.id)).explorerOuvertLe).toBeNull()
    expect(await usernamesProfessionnels()).toEqual([])
  })

  it('should let an excluded vitrine withdraw, leaving the exclusion date and reason untouched (I8)', async () => {
    const compte = await creerCompteExplorer({ excluLe: new Date(Date.now() - 60_000) })
    await db.update(vitrines).set({ explorerExclusionMotif: MOTIF }).where(eq(vitrines.id, compte.vitrine.id))
    const avant = await ligneVitrine(compte.vitrine.id)

    const reponse = await basculer(compte, false)

    const apres = await ligneVitrine(compte.vitrine.id)
    expect(reponse.status).toBe(200)
    expect(apres.explorerExcluLe?.getTime()).toBe(avant.explorerExcluLe?.getTime())
    expect(apres.explorerExclusionMotif).toBe(MOTIF)
    expect(apres.explorerOuvertLe).toBeNull()
    expect(apres.explorerChoisiLe).toBeInstanceOf(Date)
  })
})

describe('PUT /api/studio/explorer {actif:true} : réapparaître', () => {
  it('should reopen a withdrawn vitrine now and record the new decision (I5)', async () => {
    const compte = await creerCompteExplorer({ ouvertLe: null })
    const ancienneDecision = new Date(Date.now() - 5 * MS_PAR_JOUR)
    await db.update(vitrines).set({ explorerChoisiLe: ancienneDecision }).where(eq(vitrines.id, compte.vitrine.id))
    const avant = Date.now()

    const reponse = await basculer(compte, true)

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(reponse.status).toBe(200)
    expect(reponse.corps).toMatchObject({ explorer: { interrupteur: true, visible: true, manques: [] } })
    expect(ligne.explorerOuvertLe).toBeInstanceOf(Date)
    expect(ligne.explorerOuvertLe!.getTime()).toBeGreaterThanOrEqual(avant - TOLERANCE_MS)
    expect(ligne.explorerOuvertLe!.getTime()).toBeLessThanOrEqual(Date.now())
    expect(ligne.explorerChoisiLe!.getTime()).toBeGreaterThan(ancienneDecision.getTime())
    expect(ligne.explorerChoisiLe!.getTime()).toBeGreaterThanOrEqual(avant - TOLERANCE_MS)
    expect(await usernamesProfessionnels()).toEqual([compte.vitrine.username])
  })

  it('should keep the opening date of a vitrine already open for 10 days (idempotent), and still record the decision (I6)', async () => {
    const ilYA10Jours = new Date(Date.now() - 10 * MS_PAR_JOUR)
    const compte = await creerCompteExplorer({ ouvertLe: ilYA10Jours })

    const reponse = await basculer(compte, true)

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(reponse.status).toBe(200)
    expect(ligne.explorerOuvertLe?.getTime()).toBe(ilYA10Jours.getTime())
    expect(ligne.explorerChoisiLe).toBeInstanceOf(Date)
    expect(await lire(compte)).toMatchObject({ interrupteur: true, visible: true, ouvertLe: ilYA10Jours.toISOString() })
  })

  it('should answer 200 for the same choice sent twice and leave the opening date unchanged (I6, double submit)', async () => {
    const compte = await creerCompteExplorer({ ouvertLe: null })
    await basculer(compte, true)
    const premiere = await ligneVitrine(compte.vitrine.id)

    const seconde = await basculer(compte, true)

    expect(seconde.status).toBe(200)
    expect((await ligneVitrine(compte.vitrine.id)).explorerOuvertLe?.getTime()).toBe(premiere.explorerOuvertLe?.getTime())
  })

  it('should switch on a vitrine without active service: switch on, not visible, « service » missing, then visible as soon as a service is active, with no new PUT (I7)', async () => {
    const compte = await creerCompteExplorer({ service: false, ouvertLe: null })

    const reponse = await basculer(compte, true)

    expect(reponse.status).toBe(200)
    expect(await lire(compte)).toMatchObject({ interrupteur: true, visible: false, manques: ['service'] })
    expect(await usernamesProfessionnels()).toEqual([])

    await insertService(compte.vitrine.id, { actif: true })

    expect(await lire(compte)).toMatchObject({ interrupteur: true, visible: true, manques: [] })
    expect(await usernamesProfessionnels()).toEqual([compte.vitrine.username])
  })

  it('should answer 409 EXPLORER_EXCLUE with the reason and modify NOTHING for an excluded vitrine (I8)', async () => {
    const compte = await creerCompteExplorer({ ouvertLe: null, excluLe: new Date(Date.now() - 60_000) })
    await db.update(vitrines).set({ explorerExclusionMotif: MOTIF }).where(eq(vitrines.id, compte.vitrine.id))
    const avant = await instantane(vitrines, compte.vitrine.id)

    const reponse = await basculer(compte, true)

    expect(reponse.status).toBe(409)
    expect(reponse.code).toBe('EXPLORER_EXCLUE')
    expect(reponse.data).toMatchObject({ code: 'EXPLORER_EXCLUE', motif: MOTIF })
    expect(await instantane(vitrines, compte.vitrine.id)).toEqual(avant)
    expect(await usernamesProfessionnels()).toEqual([])
  })
})

describe('états particuliers : exclusion, pays fermé, publication', () => {
  it('should show the exclusion reason ONLY in the owner studio response, with the switch off, not visible and no notice (I8, I19)', async () => {
    const compte = await creerCompteExplorer({ excluLe: new Date(Date.now() - 60_000), username: 'pro-exclu' })
    await db.update(vitrines).set({ explorerExclusionMotif: MOTIF }).where(eq(vitrines.id, compte.vitrine.id))

    const etat = await lire(compte)
    const profil = await appelerStudio(compte, 'GET', 'vitrine')

    expect(etat).toMatchObject({ exclusion: { motif: MOTIF }, visible: false, avisAVoir: false })
    expect(profil.status).toBe(200)
    expect(JSON.stringify(profil.corps)).not.toContain(MOTIF)
    for (const route of ['professionnels', 'accueil', 'sitemap'] as const) {
      expect(JSON.stringify((await appelerExplorer(route)).corps), route).not.toContain(MOTIF)
    }
    expect(JSON.stringify((await appelerExplorer('recherche', {}, { q: 'cardiologue' })).corps)).not.toContain(MOTIF)
  })

  it('should report a closed country: not visible, « lieu » missing, paysOuvert false (I9)', async () => {
    const compte = await creerCompteExplorer({ pays: 'FR', villeId: null })

    const etat = await lire(compte)

    expect(etat).toMatchObject({ visible: false, manques: ['lieu'], paysOuvert: false, interrupteur: true })
  })

  it('should report « publication » missing for an unpublished vitrine and for one blocked by the administration (I9)', async () => {
    const nonPubliee = await creerCompteExplorer({ publiee: false })
    const bloquee = await creerCompteExplorer({ blocageAdmin: true })

    expect(await lire(nonPubliee)).toMatchObject({ visible: false, manques: ['publication'] })
    expect(await lire(bloquee)).toMatchObject({ visible: false, manques: ['publication'] })
  })

  it('should list every missing item at once, in the order of the contract, and never « metier » (I9, rule D2)', async () => {
    const compte = await creerCompteExplorer({ photo: false, accroche: null, service: false, metierId: null })

    const etat = await lire(compte)

    expect(etat.visible).toBe(false)
    expect(etat.manques).toEqual(['photo', 'accroche', 'service'])
    expect(etat.metier).toBeNull()
  })

  it('should keep a vitrine with a city the list does not know visible, with villeReconnue null (I13)', async () => {
    const compte = await creerCompteExplorer({ ville: 'Nkongsamba', villeId: null, username: 'pro-nkongsamba' })

    const etat = await lire(compte)

    expect(etat).toMatchObject({ visible: true, manques: [], villeReconnue: null })
    expect(await usernamesProfessionnels()).toEqual(['pro-nkongsamba'])
  })
})

describe('autorisations : une session ne pilote que sa propre vitrine', () => {
  it('should answer 400 VALIDATION when A sends the id of the vitrine of B, and leave both vitrines unchanged (I10)', async () => {
    const a = await creerCompteExplorer()
    const b = await creerCompteExplorer()
    const avantA = await instantane(vitrines, a.vitrine.id)
    const avantB = await instantane(vitrines, b.vitrine.id)

    const reponse = await appelerStudio(a, 'PUT', 'explorer', { corps: { actif: true, vitrineId: b.vitrine.id } })

    expect(reponse.status).toBe(400)
    expect(reponse.code).toBe('VALIDATION')
    expect(await instantane(vitrines, a.vitrine.id)).toEqual(avantA)
    expect(await instantane(vitrines, b.vitrine.id)).toEqual(avantB)
  })

  it('should ignore an id of another vitrine smuggled in the query string: only the vitrine of the session changes (I10)', async () => {
    const a = await creerCompteExplorer()
    const b = await creerCompteExplorer()
    const avantB = await instantane(vitrines, b.vitrine.id)

    const reponse = await appelerStudio(a, 'PUT', 'explorer', { corps: { actif: false }, query: `?vitrineId=${b.vitrine.id}&userId=${b.user.id}` })

    expect(reponse.status).toBe(200)
    expect((await ligneVitrine(a.vitrine.id)).explorerOuvertLe).toBeNull()
    expect(await instantane(vitrines, b.vitrine.id)).toEqual(avantB)
  })

  it.each([
    ['un booléen en chaîne', { actif: 'oui' }],
    ['un corps vide', {}],
    ['un champ d’exclusion', { actif: true, explorerExcluLe: null }],
    ['un champ d’ouverture', { actif: true, explorerOuvertLe: '2020-01-01T00:00:00.000Z' }],
  ])('should answer 400 VALIDATION for %s and modify nothing (I10)', async (_nom, corps) => {
    const compte = await creerCompteExplorer()
    const avant = await instantane(vitrines, compte.vitrine.id)

    const reponse = await appelerStudio(compte, 'PUT', 'explorer', { corps })

    expect(reponse.status).toBe(400)
    expect(reponse.code).toBe('VALIDATION')
    expect(await instantane(vitrines, compte.vitrine.id)).toEqual(avant)
  })

  it('should answer 401 for every Explorer studio route without a session (I10)', async () => {
    const appels = [
      appelerStudio(null, 'GET', 'explorer'),
      appelerStudio(null, 'PUT', 'explorer', { corps: { actif: true } }),
      appelerStudio(null, 'PUT', 'explorer/metier', { corps: { metierId: 'cat-avocat' } }),
      appelerStudio(null, 'GET', 'explorer/metiers', { query: '?q=avocat' }),
      appelerStudio(null, 'POST', 'explorer/avis-vu', { corps: {} }),
    ]

    const statuts = (await Promise.all(appels)).map((r) => r.status)

    expect(statuts).toEqual([401, 401, 401, 401, 401])
  })

  it('should answer 404 VITRINE_INTROUVABLE on every write for an account without vitrine (I1)', async () => {
    const sans = await creerCompteSansVitrine()

    const reponses = [
      await appelerStudio(sans, 'PUT', 'explorer', { corps: { actif: true } }),
      await appelerStudio(sans, 'PUT', 'explorer/metier', { corps: { metierId: 'cat-avocat' } }),
      await appelerStudio(sans, 'POST', 'explorer/avis-vu', { corps: {} }),
    ]

    expect(reponses.map((r) => [r.status, r.code])).toEqual([[404, 'VITRINE_INTROUVABLE'], [404, 'VITRINE_INTROUVABLE'], [404, 'VITRINE_INTROUVABLE']])
  })
})

describe('limite du nombre de changements de l’interrupteur', () => {
  it('should answer 429 with Retry-After on the change that follows the limit, leaving the state of the 10th change (I17)', async () => {
    const compte = await creerCompteExplorer()
    for (let i = 0; i < EXPLORER_INTERRUPTEUR_LIMITE; i++) {
      const reponse = await basculer(compte, i % 2 === 1)
      expect(reponse.status, `changement n° ${i + 1}`).toBe(200)
    }
    const apresLimite = await instantane(vitrines, compte.vitrine.id)

    const refusee = await basculer(compte, true)

    expect(refusee.status).toBe(429)
    expect(refusee.code).toBe('TROP_DE_REQUETES')
    const retryAfter = Number(refusee.entetes.retryAfter)
    expect(Number.isInteger(retryAfter)).toBe(true)
    expect(retryAfter).toBeGreaterThan(0)
    expect(retryAfter).toBeLessThanOrEqual(EXPLORER_INTERRUPTEUR_FENETRE_SECONDES)
    expect(await instantane(vitrines, compte.vitrine.id)).toEqual(apresLimite)
  })

  it('should not touch another user, and never count the reads (I17)', async () => {
    const saturee = await creerCompteExplorer()
    const autre = await creerCompteExplorer()
    for (let i = 0; i < EXPLORER_INTERRUPTEUR_LIMITE; i++) await basculer(saturee, i % 2 === 1)
    for (let i = 0; i < EXPLORER_INTERRUPTEUR_LIMITE + 5; i++) expect((await appelerStudio(autre, 'GET', 'explorer')).status).toBe(200)

    const refusee = await basculer(saturee, true)
    const autreChoix = await basculer(autre, false)

    expect(refusee.status).toBe(429)
    expect(autreChoix.status).toBe(200)
  })
})

describe('concurrence avec une exclusion par l’administration', () => {
  it('should leave the vitrine excluded and not visible when PUT {actif:true} races an exclusion committed meanwhile (I18)', async () => {
    const compte = await creerCompteExplorer({ ouvertLe: null })
    const lance: { reponse?: ReturnType<typeof basculer> } = {}

    await db.transaction(async (tx) => {
      await tx.update(vitrines)
        .set({ explorerExcluLe: new Date(), explorerExclusionMotif: 'Exclusion posée en même temps' })
        .where(eq(vitrines.id, compte.vitrine.id))
      // Le PUT est lancé pendant que la ligne est verrouillée par l'exclusion non validée : il lit encore la vitrine « non exclue ».
      lance.reponse = basculer(compte, true)
      // La promesse est attendue plus bas : on évite seulement qu'un rejet précoce soit signalé comme non géré pendant l'attente.
      lance.reponse.catch(() => undefined)
      await attendre(500)
    })
    const resultat = await lance.reponse!

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(resultat.status).toBe(409)
    expect(resultat.code).toBe('EXPLORER_EXCLUE')
    expect(ligne.explorerExcluLe).toBeInstanceOf(Date)
    expect(ligne.explorerExclusionMotif).toBe('Exclusion posée en même temps')
    expect(ligne.explorerOuvertLe).toBeNull()
    expect(ligne.explorerChoisiLe).toBeNull()
    expect(await lire(compte)).toMatchObject({ visible: false, exclusion: { motif: 'Exclusion posée en même temps' } })
    expect(await usernamesProfessionnels()).toEqual([])
  })

  it('should answer 404 VITRINE_INTROUVABLE for a session whose user owns no vitrine, and leave the vitrines of others alone (I10)', async () => {
    const compte = await creerCompteExplorer({ ouvertLe: null })
    const inconnue = { user: { id: randomUUID() }, session: { id: randomUUID() } }

    const reponse = await appelerStudio(inconnue, 'PUT', 'explorer', { corps: { actif: true } })

    expect(reponse).toMatchObject({ status: 404, code: 'VITRINE_INTROUVABLE' })
    expect((await ligneVitrine(compte.vitrine.id)).explorerOuvertLe).toBeNull()
  })
})
