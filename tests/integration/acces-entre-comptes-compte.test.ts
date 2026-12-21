import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { generationsIa, medias, paiements, sessions, vitrines } from '../../shared/db/schema'
import { appeler, corpsDe, creerCompte, identiteDe, installerIdentiteDeTest, instantane, retirerIdentiteDeTest, SANS_CONTENU, uploaderImage } from './support/acces-comptes'
import type { Compte } from './support/acces-comptes'
import { poserAssistant, etatOauth, viderClientsOauth } from './support/admin-a2'
import { fichiersDuMedia } from './support/disque'
import { createSession, createUser, insertGeneration } from './support/fabriques'
import { insererPaiement } from './support/abonnements'

// ACCÈS ENTRE COMPTES (IDOR) — ressources liées au COMPTE : médias, appareils (sessions), assistants, générations IA,
// paiements, et références d'image (photo de vitrine, photo d'inscription). Handlers RÉELS, vraie base.
// Convention : 404 identique à celui d'un identifiant inconnu ; image d'autrui référencée = 422 MEDIA_INVALIDE.

const STATUT_INTROUVABLE = 404
const STATUT_MEDIA_INVALIDE = 422
const STATUT_NON_AUTHENTIFIE = 401

let a: Compte
let b: Compte

beforeAll(installerIdentiteDeTest)
afterAll(retirerIdentiteDeTest)
beforeEach(async () => {
  a = await creerCompte('compte-a')
  b = await creerCompte('compte-b')
})
afterEach(viderClientsOauth)

function inconnu(): string {
  return randomUUID()
}

// ---------------------------------------------------------------------------------------------
// Médias
// ---------------------------------------------------------------------------------------------
describe('médias : B face à l’image de A', () => {
  it('should answer 404 MEDIA_INTROUVABLE, like for an unknown id, when B deletes an image of A, whose row and files stay', async () => {
    const imageA = await uploaderImage(a.user.id)
    const avant = await instantane(medias, imageA)

    const deAutrui = await appeler(b, 'studio/medias/[id].delete', { params: { id: imageA } })
    const surInconnu = await appeler(b, 'studio/medias/[id].delete', { params: { id: inconnu() } })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('MEDIA_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(medias, imageA)).toEqual(avant)
    expect(await fichiersDuMedia(imageA)).toHaveLength(3)
  })

  it('should let A delete its own image (the route itself works) and leave the image of B alone', async () => {
    const imageA = await uploaderImage(a.user.id)
    const imageB = await uploaderImage(b.user.id)

    const suppression = await appeler(a, 'studio/medias/[id].delete', { params: { id: imageA } })

    expect(suppression.status).toBe(SANS_CONTENU)
    expect(await instantane(medias, imageA)).toBeNull()
    expect(await instantane(medias, imageB)).not.toBeNull()
    expect(await fichiersDuMedia(imageB)).toHaveLength(3)
  })
})

describe('références d’image : B ne peut pas rattacher une image de A à sa vitrine ni à son inscription', () => {
  it('should answer 422 MEDIA_INVALIDE, like for an unknown image, when B sets the photo of its vitrine to an image of A', async () => {
    const imageA = await uploaderImage(a.user.id)
    const avant = await instantane(vitrines, b.vitrine.id)

    const deAutrui = await appeler(b, 'studio/vitrine/index.put', { corps: { photoMediaId: imageA } })
    const surInconnu = await appeler(b, 'studio/vitrine/index.put', { corps: { photoMediaId: inconnu() } })

    expect(deAutrui.status).toBe(STATUT_MEDIA_INVALIDE)
    expect(deAutrui.erreur?.code).toBe('MEDIA_INVALIDE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(vitrines, b.vitrine.id)).toEqual(avant)
    expect(await fichiersDuMedia(imageA)).toHaveLength(3)
  })

  it('should let A set the photo of its own vitrine (the route itself works)', async () => {
    const imageA = await uploaderImage(a.user.id)

    const reponse = await appeler(a, 'studio/vitrine/index.put', { corps: { photoMediaId: imageA } })

    expect(reponse.status).toBe(200)
    expect(((await instantane(vitrines, a.vitrine.id)) as { photo_media_id: string }).photo_media_id).toBe(imageA)
  })

  it('should answer 422 MEDIA_INVALIDE when B, still in the sign-up, attaches the photo of A', async () => {
    const imageA = await uploaderImage(a.user.id)
    const inscrit = await identiteDe(await createUser())
    const identite = await appeler(inscrit, 'studio/onboarding/index.put', {
      corps: { etape: 1, titre: 'dr', prenom: 'Cabrel', nom: 'Nguesso', metier: 'Cardiologue interventionnel', ville: 'Douala', pays: 'CM' },
    })
    expect(identite.status).toBe(200)

    const deAutrui = await appeler(inscrit, 'studio/onboarding/index.put', { corps: { etape: 2, photoMediaId: imageA } })
    const surInconnu = await appeler(inscrit, 'studio/onboarding/index.put', { corps: { etape: 2, photoMediaId: inconnu() } })

    expect(deAutrui.status).toBe(STATUT_MEDIA_INVALIDE)
    expect(deAutrui.erreur?.code).toBe('MEDIA_INVALIDE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await fichiersDuMedia(imageA)).toHaveLength(3)
  })
})

// ---------------------------------------------------------------------------------------------
// Appareils (sessions) : révoquer la session d'autrui = déconnecter autrui
// ---------------------------------------------------------------------------------------------
describe('appareils : B face aux sessions de A', () => {
  it('should answer 404 APPAREIL_INTROUVABLE, like for an unknown id, when B revokes a session of A, which stays valid', async () => {
    const avant = await instantane(sessions, a.session.id)

    const deAutrui = await appeler(b, 'studio/appareils/[id].delete', { params: { id: a.session.id } })
    const surInconnu = await appeler(b, 'studio/appareils/[id].delete', { params: { id: inconnu() } })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('APPAREIL_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(sessions, a.session.id)).toEqual(avant)
  })

  it('should not list the sessions of A for B, while A revokes another own session (the route itself works)', async () => {
    const autreAppareil = await createSession(a.user.id)

    const listeB = corpsDe<unknown>(await appeler(b, 'studio/appareils/index.get'))
    const revocation = await appeler(a, 'studio/appareils/[id].delete', { params: { id: autreAppareil.id } })

    expect(JSON.stringify(listeB)).not.toContain(a.session.id)
    expect(JSON.stringify(listeB)).not.toContain(autreAppareil.id)
    expect(revocation.status).toBe(SANS_CONTENU)
    expect(await instantane(sessions, autreAppareil.id)).toBeNull()
    expect(await instantane(sessions, a.session.id)).not.toBeNull()
  })

  it('should answer 401 to a revocation without any session (no existence oracle either)', async () => {
    const sansSession = await appeler(null, 'studio/appareils/[id].delete', { params: { id: a.session.id } })

    expect(sansSession.status).toBe(STATUT_NON_AUTHENTIFIE)
    expect(await instantane(sessions, a.session.id)).not.toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------
// Assistants (consentements OAuth) : révoquer l'assistant d'autrui = couper son accès
// ---------------------------------------------------------------------------------------------
describe('assistants : B face aux assistants de A', () => {
  it('should answer 404 ASSISTANT_INTROUVABLE, like for an unknown id, when B revokes an assistant of A, whose consent and tokens stay', async () => {
    const assistantA = await poserAssistant(a.user.id)
    const avant = await etatOauth(a.user.id)

    const deAutrui = await appeler(b, 'studio/assistants/[id].delete', { params: { id: assistantA.consentementId } })
    const surInconnu = await appeler(b, 'studio/assistants/[id].delete', { params: { id: inconnu() } })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('ASSISTANT_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(avant).toEqual({ consentements: 1, jetonsAcces: 1, jetonsRenouvellement: 1 })
    expect(await etatOauth(a.user.id)).toEqual(avant)
  })

  it('should keep the consent and the tokens of A when B, who authorised the SAME assistant, revokes its own consent', async () => {
    const assistantA = await poserAssistant(a.user.id)
    const assistantB = await poserAssistant(b.user.id, { clientId: assistantA.clientId, clientExistant: true })

    const revocation = await appeler(b, 'studio/assistants/[id].delete', { params: { id: assistantB.consentementId } })

    expect(revocation.status).toBe(SANS_CONTENU)
    expect(await etatOauth(b.user.id)).toEqual({ consentements: 0, jetonsAcces: 0, jetonsRenouvellement: 0 })
    expect(await etatOauth(a.user.id)).toEqual({ consentements: 1, jetonsAcces: 1, jetonsRenouvellement: 1 })
  })

  it('should not show the assistants and the journal of A to B, while A sees its own (the route itself works)', async () => {
    const assistantA = await poserAssistant(a.user.id, { nom: 'Assistant secret de A' })

    const vueB = corpsDe<unknown>(await appeler(b, 'studio/assistants/index.get'))
    const journalB = corpsDe<{ entrees: unknown[] }>(await appeler(b, 'studio/assistants/journal.get'))
    const vueA = corpsDe<unknown>(await appeler(a, 'studio/assistants/index.get'))

    expect(JSON.stringify(vueB)).not.toContain(assistantA.consentementId)
    expect(JSON.stringify(vueB)).not.toContain('Assistant secret de A')
    expect(journalB.entrees).toEqual([])
    expect(JSON.stringify(vueA)).toContain(assistantA.consentementId)
  })

  it('should answer 401 without any session on the three assistant routes', async () => {
    const assistantA = await poserAssistant(a.user.id)

    const reponses = await Promise.all([
      appeler(null, 'studio/assistants/[id].delete', { params: { id: assistantA.consentementId } }),
      appeler(null, 'studio/assistants/index.get'),
      appeler(null, 'studio/assistants/journal.get'),
    ])

    for (const reponse of reponses) expect(reponse.status).toBe(STATUT_NON_AUTHENTIFIE)
    expect((await etatOauth(a.user.id)).consentements).toBe(1)
  })
})

// ---------------------------------------------------------------------------------------------
// Générations IA et paiements : lecture seule, jamais d'oracle d'existence
// ---------------------------------------------------------------------------------------------
describe('générations IA : B face à la génération de A', () => {
  it('should answer 404 GENERATION_INTROUVABLE, like for an unknown or a malformed id, when B reads a generation of A', async () => {
    const generationA = await insertGeneration(a.user.id)
    const avant = await instantane(generationsIa, generationA.id)

    const deAutrui = await appeler(b, 'studio/generations/[id].get', { params: { id: generationA.id } })
    const surInconnu = await appeler(b, 'studio/generations/[id].get', { params: { id: inconnu() } })
    const malformee = await appeler(b, 'studio/generations/[id].get', { params: { id: 'pas-un-uuid' } })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('GENERATION_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(deAutrui).toEqual(malformee)
    expect(await instantane(generationsIa, generationA.id)).toEqual(avant)
  })

  it('should let A read its own generation (the route itself works)', async () => {
    const generationA = await insertGeneration(a.user.id)

    const lecture = await appeler(a, 'studio/generations/[id].get', { params: { id: generationA.id } })

    expect(lecture.status).toBe(200)
    expect(JSON.stringify(lecture.corps)).toContain(generationA.id)
  })
})

describe('paiements : B face au paiement de A', () => {
  it('should answer 404 PAIEMENT_INTROUVABLE, like for an unknown id, when B follows a payment of A, which stays unchanged', async () => {
    const paiementA = await insererPaiement(a.user.id)
    const avant = await instantane(paiements, paiementA.id)

    const deAutrui = await appeler(b, 'studio/abonnement/paiements/[id].get', { params: { id: paiementA.id } })
    const surInconnu = await appeler(b, 'studio/abonnement/paiements/[id].get', { params: { id: inconnu() } })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('PAIEMENT_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(paiements, paiementA.id)).toEqual(avant)
  })

  it('should let A follow its own payment (the route itself works)', async () => {
    const paiementA = await insererPaiement(a.user.id)

    const lecture = await appeler(a, 'studio/abonnement/paiements/[id].get', { params: { id: paiementA.id } })

    expect(lecture.status).toBe(200)
    expect(JSON.stringify(lecture.corps)).toContain(paiementA.id)
  })
})
