import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { liens, medias, realisations, services, temoignages } from '../../shared/db/schema'
import { appeler, compterDeLaVitrine, corpsDe, creerCompte, installerIdentiteDeTest, instantane, retirerIdentiteDeTest, SANS_CONTENU, uploaderImage } from './support/acces-comptes'
import type { Compte } from './support/acces-comptes'
import { fichiersDuMedia } from './support/disque'
import { insertMediaRow } from './support/fabriques'

// ACCÈS ENTRE COMPTES (IDOR) — les quatre listes du studio : services, réalisations, témoignages, liens.
// Deux comptes réels (A et B), les handlers de route RÉELS, la vraie base : B ne lit, ne modifie, ne supprime, ne réordonne
// ni ne référence jamais rien de A. Convention du projet : 404 (jamais 403), identique à celle d'un identifiant inexistant
// (aucune fuite d'existence) ; une image d'autrui référencée = 422 MEDIA_INVALIDE, identique à celle d'une image inconnue.
// L'identité est simulée (voir support/acces-comptes.ts) ; l'autorisation testée ne l'est pas.

const STATUT_INTROUVABLE = 404
const STATUT_ORDRE_INVALIDE = 422
const STATUT_MEDIA_INVALIDE = 422
const STATUT_VALIDATION = 400

let a: Compte
let b: Compte

beforeAll(installerIdentiteDeTest)
afterAll(retirerIdentiteDeTest)
beforeEach(async () => {
  a = await creerCompte('acces-a')
  b = await creerCompte('acces-b')
})

function inconnu(): string {
  return randomUUID()
}

interface ServiceDto { service: { id: string } }
interface RealisationDto { realisation: { id: string } }
interface LienDto { lien: { id: string } }
interface TemoignageDto { temoignage: { id: string, slug: string } }

// ---------------------------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------------------------
describe('services : B face au service de A', () => {
  const SERVICE = { titre: 'Service de A', type: 'rdv', dureeMin: 30, tarif: 'gratuit' }
  let serviceA: string
  let imageA: string
  let serviceB: string

  beforeEach(async () => {
    imageA = await uploaderImage(a.user.id)
    serviceA = corpsDe<ServiceDto>(await appeler(a, 'studio/services/index.post', { corps: { ...SERVICE, imageMediaId: imageA } })).service.id
    serviceB = corpsDe<ServiceDto>(await appeler(b, 'studio/services/index.post', { corps: { ...SERVICE, titre: 'Service de B' } })).service.id
  })

  const ACTIONS_SUR_UN_SERVICE = [
    { nom: 'lire (GET)', route: 'studio/services/[id].get', corps: undefined },
    { nom: 'modifier (PUT)', route: 'studio/services/[id].put', corps: { titre: 'Piraté', actif: false } },
    { nom: 'supprimer (DELETE)', route: 'studio/services/[id].delete', corps: undefined },
  ] as const

  it.each(ACTIONS_SUR_UN_SERVICE)('should answer 404 SERVICE_INTROUVABLE, like for an unknown id, when B tries to $nom the service of A', async ({ route, corps }) => {
    const avant = await instantane(services, serviceA)

    const deAutrui = await appeler(b, route, { params: { id: serviceA }, corps })
    const surInconnu = await appeler(b, route, { params: { id: inconnu() }, corps })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('SERVICE_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(services, serviceA)).toEqual(avant)
    expect(await fichiersDuMedia(imageA)).toHaveLength(3)
  })

  it('should keep the service of A readable and unchanged for A after every attempt of B (the route itself works)', async () => {
    const avant = await instantane(services, serviceA)
    for (const { route, corps } of ACTIONS_SUR_UN_SERVICE) await appeler(b, route, { params: { id: serviceA }, corps })

    const lecture = await appeler(a, 'studio/services/[id].get', { params: { id: serviceA } })

    expect(lecture.status).toBe(200)
    expect(corpsDe<ServiceDto>(lecture).service.id).toBe(serviceA)
    expect(await instantane(services, serviceA)).toEqual(avant)
  })

  it('should let A modify then delete its own service: the refusals above come from ownership, not from a broken route', async () => {
    const avant = await instantane(services, serviceA)

    const modif = await appeler(a, 'studio/services/[id].put', { params: { id: serviceA }, corps: { titre: 'Renommé par A' } })
    const apresModif = await instantane(services, serviceA)
    const suppression = await appeler(a, 'studio/services/[id].delete', { params: { id: serviceA } })

    expect(modif.status).toBe(200)
    expect(apresModif).not.toEqual(avant)
    expect(suppression.status).toBe(SANS_CONTENU)
    expect(await instantane(services, serviceA)).toBeNull()
  })

  it('should neither list nor reorder the service of A for B, and answer like for an unknown id (422 ORDRE_INVALIDE)', async () => {
    const ordreAvant = await instantane(services, serviceA)
    const ordreB = await instantane(services, serviceB)

    const liste = corpsDe<{ services: Array<{ id: string }> }>(await appeler(b, 'studio/services/index.get'))
    const deAutrui = await appeler(b, 'studio/services/reordonner.post', { corps: { ids: [serviceB, serviceA] } })
    const surInconnu = await appeler(b, 'studio/services/reordonner.post', { corps: { ids: [serviceB, inconnu()] } })

    expect(liste.services.map((s) => s.id)).toEqual([serviceB])
    expect(deAutrui.status).toBe(STATUT_ORDRE_INVALIDE)
    expect(deAutrui.erreur?.code).toBe('ORDRE_INVALIDE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(services, serviceA)).toEqual(ordreAvant)
    expect(await instantane(services, serviceB)).toEqual(ordreB)
  })

  it('should answer 422 MEDIA_INVALIDE, like for an unknown image, when B points its own service at an image of A', async () => {
    const avant = await instantane(services, serviceB)

    const deAutrui = await appeler(b, 'studio/services/[id].put', { params: { id: serviceB }, corps: { imageMediaId: imageA } })
    const surInconnu = await appeler(b, 'studio/services/[id].put', { params: { id: serviceB }, corps: { imageMediaId: inconnu() } })

    expect(deAutrui.status).toBe(STATUT_MEDIA_INVALIDE)
    expect(deAutrui.erreur?.code).toBe('MEDIA_INVALIDE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(services, serviceB)).toEqual(avant)
    expect(await instantane(medias, imageA)).not.toBeNull()
    expect(await fichiersDuMedia(imageA)).toHaveLength(3)
  })

  it('should answer 422 MEDIA_INVALIDE and create nothing when B creates a service with an image of A', async () => {
    const avant = await compterDeLaVitrine(services, b.vitrine.id)

    const reponse = await appeler(b, 'studio/services/index.post', { corps: { ...SERVICE, titre: 'Volé', imageMediaId: imageA } })

    expect(reponse.status).toBe(STATUT_MEDIA_INVALIDE)
    expect(reponse.erreur?.code).toBe('MEDIA_INVALIDE')
    expect(await compterDeLaVitrine(services, b.vitrine.id)).toBe(avant)
  })

  it('should never let a body choose the owner: a vitrineId of A in a creation or an update changes nothing of A', async () => {
    const avantA = await instantane(services, serviceA)
    const nbAvant = await compterDeLaVitrine(services, a.vitrine.id)

    const creation = await appeler(b, 'studio/services/index.post', { corps: { ...SERVICE, titre: 'Injecté', vitrineId: a.vitrine.id } })
    const miseAJour = await appeler(b, 'studio/services/[id].put', { params: { id: serviceB }, corps: { vitrineId: a.vitrine.id, titre: 'Déplacé' } })

    // Schémas stricts : une clé inconnue est refusée (400), jamais ignorée en silence ni appliquée.
    for (const reponse of [creation, miseAJour]) {
      expect(reponse.status).toBe(STATUT_VALIDATION)
      expect(reponse.erreur?.code).toBe('VALIDATION')
    }
    expect(await compterDeLaVitrine(services, a.vitrine.id)).toBe(nbAvant)
    expect(await instantane(services, serviceA)).toEqual(avantA)
    const ligneB = (await instantane(services, serviceB)) as { vitrine_id: string }
    expect(ligneB.vitrine_id).toBe(b.vitrine.id)
  })
})

// ---------------------------------------------------------------------------------------------
// Réalisations
// ---------------------------------------------------------------------------------------------
describe('réalisations : B face à la réalisation de A', () => {
  let realisationA: string
  let imageA: string
  let galerieA: string
  let realisationB: string
  let imageB: string

  beforeEach(async () => {
    imageA = await uploaderImage(a.user.id)
    galerieA = await uploaderImage(a.user.id)
    imageB = (await insertMediaRow(b.user.id)).id
    realisationA = corpsDe<RealisationDto>(await appeler(a, 'studio/realisations/index.post', {
      corps: { titre: 'Réalisation de A', imageMediaId: imageA, galerie: [galerieA] },
    })).realisation.id
    realisationB = corpsDe<RealisationDto>(await appeler(b, 'studio/realisations/index.post', {
      corps: { titre: 'Réalisation de B', imageMediaId: imageB },
    })).realisation.id
  })

  const ACTIONS = [
    { nom: 'lire (GET)', route: 'studio/realisations/[id].get', corps: undefined },
    { nom: 'modifier (PUT)', route: 'studio/realisations/[id].put', corps: { titre: 'Piratée', actif: false } },
    { nom: 'supprimer (DELETE)', route: 'studio/realisations/[id].delete', corps: undefined },
  ] as const

  it.each(ACTIONS)('should answer 404 REALISATION_INTROUVABLE, like for an unknown id, when B tries to $nom the realisation of A', async ({ route, corps }) => {
    const avant = await instantane(realisations, realisationA)

    const deAutrui = await appeler(b, route, { params: { id: realisationA }, corps })
    const surInconnu = await appeler(b, route, { params: { id: inconnu() }, corps })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('REALISATION_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(realisations, realisationA)).toEqual(avant)
    expect(await fichiersDuMedia(imageA)).toHaveLength(3)
    expect(await fichiersDuMedia(galerieA)).toHaveLength(3)
  })

  it('should keep the realisation of A (gallery included) readable and unchanged for A after every attempt of B', async () => {
    const avant = await instantane(realisations, realisationA)
    for (const { route, corps } of ACTIONS) await appeler(b, route, { params: { id: realisationA }, corps })

    const lecture = await appeler(a, 'studio/realisations/[id].get', { params: { id: realisationA } })

    expect(lecture.status).toBe(200)
    expect(JSON.stringify(lecture.corps)).toContain(galerieA)
    expect(await instantane(realisations, realisationA)).toEqual(avant)
  })

  it('should neither list nor reorder the realisation of A for B (422 ORDRE_INVALIDE, like for an unknown id)', async () => {
    const avantA = await instantane(realisations, realisationA)

    const liste = corpsDe<{ realisations: Array<{ id: string }> }>(await appeler(b, 'studio/realisations/index.get'))
    const deAutrui = await appeler(b, 'studio/realisations/reordonner.post', { corps: { ids: [realisationB, realisationA] } })
    const surInconnu = await appeler(b, 'studio/realisations/reordonner.post', { corps: { ids: [realisationB, inconnu()] } })

    expect(liste.realisations.map((r) => r.id)).toEqual([realisationB])
    expect(deAutrui.status).toBe(STATUT_ORDRE_INVALIDE)
    expect(deAutrui.erreur?.code).toBe('ORDRE_INVALIDE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(realisations, realisationA)).toEqual(avantA)
  })

  it.each([
    { nom: 'l’image principale', corps: (cible: { image: string, galerie: string }) => ({ imageMediaId: cible.image }) },
    { nom: 'la galerie', corps: (cible: { image: string, galerie: string }) => ({ galerie: [cible.galerie] }) },
  ])('should answer 422 MEDIA_INVALIDE, like for an unknown image, when B points its own realisation at $nom of A', async ({ corps }) => {
    const avant = await instantane(realisations, realisationB)

    const deAutrui = await appeler(b, 'studio/realisations/[id].put', { params: { id: realisationB }, corps: corps({ image: imageA, galerie: galerieA }) })
    const surInconnu = await appeler(b, 'studio/realisations/[id].put', { params: { id: realisationB }, corps: corps({ image: inconnu(), galerie: inconnu() }) })

    expect(deAutrui.status).toBe(STATUT_MEDIA_INVALIDE)
    expect(deAutrui.erreur?.code).toBe('MEDIA_INVALIDE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(realisations, realisationB)).toEqual(avant)
    expect(await fichiersDuMedia(imageA)).toHaveLength(3)
    expect(await fichiersDuMedia(galerieA)).toHaveLength(3)
  })

  it('should answer 422 MEDIA_INVALIDE and create nothing when B creates a realisation with an image or a gallery of A', async () => {
    const avant = await compterDeLaVitrine(realisations, b.vitrine.id)

    const principale = await appeler(b, 'studio/realisations/index.post', { corps: { titre: 'Volée', imageMediaId: imageA } })
    const galerie = await appeler(b, 'studio/realisations/index.post', { corps: { titre: 'Volée', imageMediaId: imageB, galerie: [galerieA] } })

    for (const reponse of [principale, galerie]) {
      expect(reponse.status).toBe(STATUT_MEDIA_INVALIDE)
      expect(reponse.erreur?.code).toBe('MEDIA_INVALIDE')
    }
    expect(await compterDeLaVitrine(realisations, b.vitrine.id)).toBe(avant)
  })

  it('should never let a body choose the owner: a vitrineId of A changes nothing of A', async () => {
    const avantA = await instantane(realisations, realisationA)
    const nbAvant = await compterDeLaVitrine(realisations, a.vitrine.id)

    const creation = await appeler(b, 'studio/realisations/index.post', { corps: { titre: 'Injectée', imageMediaId: imageB, vitrineId: a.vitrine.id } })
    const miseAJour = await appeler(b, 'studio/realisations/[id].put', { params: { id: realisationB }, corps: { vitrineId: a.vitrine.id } })

    for (const reponse of [creation, miseAJour]) {
      expect(reponse.status).toBe(STATUT_VALIDATION)
      expect(reponse.erreur?.code).toBe('VALIDATION')
    }

    expect(await compterDeLaVitrine(realisations, a.vitrine.id)).toBe(nbAvant)
    expect(await instantane(realisations, realisationA)).toEqual(avantA)
    expect(((await instantane(realisations, realisationB)) as { vitrine_id: string }).vitrine_id).toBe(b.vitrine.id)
  })
})

// ---------------------------------------------------------------------------------------------
// Témoignages (adressés par `slug`, unique PAR vitrine : deux comptes peuvent porter le même)
// ---------------------------------------------------------------------------------------------
describe('témoignages : B face au témoignage de A', () => {
  const SLUG_A = 'avis-de-a'
  const SLUG_COMMUN = 'avis-commun'
  let temoignageA: string

  beforeEach(async () => {
    temoignageA = corpsDe<TemoignageDto>(await appeler(a, 'studio/temoignages/index.post', {
      corps: { slug: SLUG_A, auteur: 'Client de A', texte: 'Excellent.' },
    })).temoignage.id
  })

  const ACTIONS = [
    { nom: 'lire (GET)', route: 'studio/temoignages/[slug].get', corps: undefined },
    { nom: 'modifier (PUT)', route: 'studio/temoignages/[slug].put', corps: { texte: 'Piraté.' } },
    { nom: 'supprimer (DELETE)', route: 'studio/temoignages/[slug].delete', corps: undefined },
  ] as const

  it.each(ACTIONS)('should answer 404 TEMOINAGE_INTROUVABLE, like for an unknown slug, when B tries to $nom the testimonial of A by its slug', async ({ route, corps }) => {
    const avant = await instantane(temoignages, temoignageA)

    const deAutrui = await appeler(b, route, { params: { slug: SLUG_A }, corps })
    const surInconnu = await appeler(b, route, { params: { slug: 'slug-inconnu' }, corps })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('TEMOINAGE_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(temoignages, temoignageA)).toEqual(avant)
  })

  it('should only ever touch the testimonial of the caller when both accounts use the same slug', async () => {
    const duB = corpsDe<TemoignageDto>(await appeler(b, 'studio/temoignages/index.post', {
      corps: { slug: SLUG_COMMUN, auteur: 'Client de B', texte: 'Texte de B.' },
    })).temoignage.id
    const communA = corpsDe<TemoignageDto>(await appeler(a, 'studio/temoignages/index.post', {
      corps: { slug: SLUG_COMMUN, auteur: 'Client de A', texte: 'Texte de A.' },
    })).temoignage.id
    const avantA = await instantane(temoignages, communA)

    const modif = await appeler(b, 'studio/temoignages/[slug].put', { params: { slug: SLUG_COMMUN }, corps: { texte: 'Modifié par B.' } })
    const suppression = await appeler(b, 'studio/temoignages/[slug].delete', { params: { slug: SLUG_COMMUN } })

    expect(modif.status).toBe(200)
    expect(suppression.status).toBe(SANS_CONTENU)
    expect(await instantane(temoignages, duB)).toBeNull()
    expect(await instantane(temoignages, communA)).toEqual(avantA)
    expect(((await instantane(temoignages, communA)) as { texte: string }).texte).toBe('Texte de A.')
  })

  it('should neither list nor reorder the testimonial of A for B (422 ORDRE_INVALIDE, like for an unknown id)', async () => {
    const avantA = await instantane(temoignages, temoignageA)

    const liste = corpsDe<{ temoignages: Array<{ id: string }> }>(await appeler(b, 'studio/temoignages/index.get'))
    const deAutrui = await appeler(b, 'studio/temoignages/reordonner.post', { corps: { ids: [temoignageA] } })
    const surInconnu = await appeler(b, 'studio/temoignages/reordonner.post', { corps: { ids: [inconnu()] } })

    expect(liste.temoignages).toEqual([])
    expect(deAutrui.status).toBe(STATUT_ORDRE_INVALIDE)
    expect(deAutrui.erreur?.code).toBe('ORDRE_INVALIDE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(temoignages, temoignageA)).toEqual(avantA)
  })

  it('should never let a body choose the owner: a vitrineId of A in a creation changes nothing of A', async () => {
    const nbAvant = await compterDeLaVitrine(temoignages, a.vitrine.id)

    const creation = await appeler(b, 'studio/temoignages/index.post', { corps: { slug: 'injecte', auteur: 'Pirate', texte: 'Texte.', vitrineId: a.vitrine.id } })

    expect(creation.status).toBe(STATUT_VALIDATION)
    expect(creation.erreur?.code).toBe('VALIDATION')
    expect(await compterDeLaVitrine(temoignages, a.vitrine.id)).toBe(nbAvant)
  })
})

// ---------------------------------------------------------------------------------------------
// Liens
// ---------------------------------------------------------------------------------------------
describe('liens : B face au lien de A', () => {
  const LIEN = { type: 'libre', libelle: 'Site de A', url: 'https://exemple.com/a' }
  let lienA: string
  let lienB: string

  beforeEach(async () => {
    lienA = corpsDe<LienDto>(await appeler(a, 'studio/liens/index.post', { corps: LIEN })).lien.id
    lienB = corpsDe<LienDto>(await appeler(b, 'studio/liens/index.post', { corps: { ...LIEN, libelle: 'Site de B' } })).lien.id
  })

  const ACTIONS = [
    { nom: 'lire (GET)', route: 'studio/liens/[id].get', corps: undefined },
    { nom: 'modifier (PUT)', route: 'studio/liens/[id].put', corps: { libelle: 'Piraté', actif: false } },
    { nom: 'supprimer (DELETE)', route: 'studio/liens/[id].delete', corps: undefined },
  ] as const

  it.each(ACTIONS)('should answer 404 LIEN_INTROUVABLE, like for an unknown id, when B tries to $nom the link of A', async ({ route, corps }) => {
    const avant = await instantane(liens, lienA)

    const deAutrui = await appeler(b, route, { params: { id: lienA }, corps })
    const surInconnu = await appeler(b, route, { params: { id: inconnu() }, corps })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('LIEN_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(liens, lienA)).toEqual(avant)
  })

  it('should neither list nor reorder the link of A for B (422 ORDRE_INVALIDE, like for an unknown id)', async () => {
    const avantA = await instantane(liens, lienA)
    const avantB = await instantane(liens, lienB)

    const liste = corpsDe<{ liens: Array<{ id: string }> }>(await appeler(b, 'studio/liens/index.get'))
    const deAutrui = await appeler(b, 'studio/liens/reordonner.post', { corps: { ids: [lienB, lienA] } })
    const surInconnu = await appeler(b, 'studio/liens/reordonner.post', { corps: { ids: [lienB, inconnu()] } })

    expect(liste.liens.map((l) => l.id)).toEqual([lienB])
    expect(deAutrui.status).toBe(STATUT_ORDRE_INVALIDE)
    expect(deAutrui.erreur?.code).toBe('ORDRE_INVALIDE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(liens, lienA)).toEqual(avantA)
    expect(await instantane(liens, lienB)).toEqual(avantB)
  })

  it('should never let a body choose the owner: a vitrineId of A changes nothing of A', async () => {
    const avantA = await instantane(liens, lienA)
    const nbAvant = await compterDeLaVitrine(liens, a.vitrine.id)

    const creation = await appeler(b, 'studio/liens/index.post', { corps: { ...LIEN, libelle: 'Injecté', vitrineId: a.vitrine.id } })
    // La mise à jour d'un lien n'est pas stricte : la clé inconnue est écartée, elle ne déplace jamais le lien.
    await appeler(b, 'studio/liens/[id].put', { params: { id: lienB }, corps: { vitrineId: a.vitrine.id, libelle: 'Renommé' } })

    expect(creation.status).toBe(STATUT_VALIDATION)
    expect(creation.erreur?.code).toBe('VALIDATION')

    expect(await compterDeLaVitrine(liens, a.vitrine.id)).toBe(nbAvant)
    expect(await instantane(liens, lienA)).toEqual(avantA)
    expect(((await instantane(liens, lienB)) as { vitrine_id: string }).vitrine_id).toBe(b.vitrine.id)
  })

  it('should keep the link of A readable and unchanged for A after every attempt of B (the route itself works)', async () => {
    const avant = await instantane(liens, lienA)
    for (const { route, corps } of ACTIONS) await appeler(b, route, { params: { id: lienA }, corps })

    const lecture = await appeler(a, 'studio/liens/[id].get', { params: { id: lienA } })

    expect(lecture.status).toBe(200)
    expect(await instantane(liens, lienA)).toEqual(avant)
  })
})
