import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { demandes, indisponibilites, messages, reservations } from '../../shared/db/schema'
import { appeler, compterEmailsTransactionnels, corpsDe, identiteDe, installerIdentiteDeTest, instantane, retirerIdentiteDeTest, SANS_CONTENU } from './support/acces-comptes'
import { creerContexteAgenda, DEBUT_CRENEAU, insererDisponibilite, insererReservation, lireIndisponibilites, lireReservations } from './support/agenda'
import type { ContexteAgenda } from './support/agenda'
import { demandesService } from './support/modules'

// ACCÈS ENTRE COMPTES (IDOR) — agenda, réservations, demandes, messages, et routes PUBLIQUES qui reçoivent un identifiant.
// Deux vitrines publiées (A et B), handlers RÉELS, vraie base. B n'agit jamais sur ce qui appartient à A, et un refus ne
// produit AUCUN effet de bord (aucun e-mail au visiteur d'A, aucune transition d'état). Même réponse qu'un identifiant inconnu.

const STATUT_INTROUVABLE = 404
const STATUT_CREE = 201
const IDENTIFIANT_VISITEUR = { nom: 'Alice Visiteur', email: 'alice.visiteur@exemple.test', telephone: '+237699000003' }
const CONTACT_PUBLIC = { ...IDENTIFIANT_VISITEUR, siteWeb: '' }
const SUJET_MESSAGE = 'question_avant_reservation' as const

interface Cote {
  ctx: ContexteAgenda
  identite: Awaited<ReturnType<typeof identiteDe>>
}

let a: Cote
let b: Cote

const messagesService = () => import('../../server/services/messages')

async function cote(username: string, typeService: 'rdv' | 'devis' = 'rdv'): Promise<Cote> {
  const ctx = await creerContexteAgenda({ username, typeService })
  return { ctx, identite: await identiteDe(ctx.user) }
}

beforeAll(installerIdentiteDeTest)
afterAll(retirerIdentiteDeTest)

function inconnu(): string {
  return randomUUID()
}

// ---------------------------------------------------------------------------------------------
// Réservations : confirmer, refuser, annuler
// ---------------------------------------------------------------------------------------------
describe('réservations : B face à la réservation de A', () => {
  let reservationA: string

  beforeEach(async () => {
    a = await cote('agenda-res-a')
    b = await cote('agenda-res-b')
    reservationA = (await insererReservation(a.ctx.vitrine.id, a.ctx.service.id, { statut: 'en_attente' })).id
  })

  const ACTIONS = [
    { nom: 'confirmer', route: 'studio/reservations/[id]/confirmer.patch', corps: undefined },
    { nom: 'refuser', route: 'studio/reservations/[id]/refuser.patch', corps: undefined },
    { nom: 'annuler', route: 'studio/reservations/[id]/annuler.patch', corps: { motif: 'Annulée par un intrus' } },
  ] as const

  it.each(ACTIONS)('should answer 404 RESERVATION_INTROUVABLE, like for an unknown id, when B tries to $nom the reservation of A, with no e-mail and no state change', async ({ route, corps }) => {
    const avant = await instantane(reservations, reservationA)
    const emailsAvant = await compterEmailsTransactionnels()

    const deAutrui = await appeler(b.identite, route, { params: { id: reservationA }, corps })
    const surInconnu = await appeler(b.identite, route, { params: { id: inconnu() }, corps })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('RESERVATION_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(reservations, reservationA)).toEqual(avant)
    expect(await compterEmailsTransactionnels()).toBe(emailsAvant)
  })

  it('should not list the reservations of A for B, while A lists and confirms its own (the route itself works)', async () => {
    const listeB = corpsDe<{ items?: unknown[], reservations?: unknown[] }>(await appeler(b.identite, 'studio/reservations/index.get'))
    const confirmation = await appeler(a.identite, 'studio/reservations/[id]/confirmer.patch', { params: { id: reservationA } })

    expect(JSON.stringify(listeB)).not.toContain(reservationA)
    expect(confirmation.status).toBe(200)
    expect((await lireReservations(a.ctx.vitrine.id))[0]?.statut).toBe('confirmee')
  })

  it('should keep a reservation of A refused by B refusable by A afterwards (no hidden transition)', async () => {
    await appeler(b.identite, 'studio/reservations/[id]/refuser.patch', { params: { id: reservationA } })
    await appeler(b.identite, 'studio/reservations/[id]/confirmer.patch', { params: { id: reservationA } })

    const refus = await appeler(a.identite, 'studio/reservations/[id]/refuser.patch', { params: { id: reservationA } })

    expect(refus.status).toBe(200)
    expect((await lireReservations(a.ctx.vitrine.id))[0]?.statut).toBe('refusee')
  })
})

// ---------------------------------------------------------------------------------------------
// Demandes
// ---------------------------------------------------------------------------------------------
describe('demandes : B face à la demande de A', () => {
  let demandeA: string

  beforeEach(async () => {
    a = await cote('agenda-dem-a', 'devis')
    b = await cote('agenda-dem-b', 'devis')
    const { createDemande } = await demandesService()
    demandeA = (await createDemande(a.ctx.vitrine.username, { serviceSlug: a.ctx.service.slug, ...IDENTIFIANT_VISITEUR, message: 'Un devis ?' })).item.id
  })

  it('should answer 404 DEMANDE_INTROUVABLE, like for an unknown id, when B changes the status of the demande of A', async () => {
    const avant = await instantane(demandes, demandeA)
    const emailsAvant = await compterEmailsTransactionnels()

    const deAutrui = await appeler(b.identite, 'studio/demandes/[id].patch', { params: { id: demandeA }, corps: { statut: 'traitee' } })
    const surInconnu = await appeler(b.identite, 'studio/demandes/[id].patch', { params: { id: inconnu() }, corps: { statut: 'traitee' } })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('DEMANDE_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(demandes, demandeA)).toEqual(avant)
    expect(await compterEmailsTransactionnels()).toBe(emailsAvant)
  })

  it('should not list the demande of A for B, while A changes the status of its own (the route itself works)', async () => {
    const listeB = corpsDe<unknown>(await appeler(b.identite, 'studio/demandes/index.get'))
    const miseAJour = await appeler(a.identite, 'studio/demandes/[id].patch', { params: { id: demandeA }, corps: { statut: 'traitee' } })

    expect(JSON.stringify(listeB)).not.toContain(demandeA)
    expect(miseAJour.status).toBe(200)
    expect(((await instantane(demandes, demandeA)) as { statut: string }).statut).toBe('traitee')
  })
})

// ---------------------------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------------------------
describe('messages : B face au message de A', () => {
  let messageA: string

  beforeEach(async () => {
    a = await cote('agenda-msg-a')
    b = await cote('agenda-msg-b')
    const { createMessage } = await messagesService()
    messageA = (await createMessage(a.ctx.vitrine.username, { ...IDENTIFIANT_VISITEUR, sujet: SUJET_MESSAGE, message: 'Bonjour.' })).item.id
  })

  it('should answer 404 MESSAGE_INTROUVABLE, like for an unknown id, when B marks the message of A as read, which stays unread', async () => {
    const avant = await instantane(messages, messageA)

    const deAutrui = await appeler(b.identite, 'studio/messages/[id]/lu.post', { params: { id: messageA }, corps: {} })
    const surInconnu = await appeler(b.identite, 'studio/messages/[id]/lu.post', { params: { id: inconnu() }, corps: {} })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('MESSAGE_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(messages, messageA)).toEqual(avant)
    expect(((await instantane(messages, messageA)) as { lu_le: string | null }).lu_le).toBeNull()
  })

  it('should not list the message of A for B, while A marks its own as read (the route itself works)', async () => {
    const listeB = corpsDe<unknown>(await appeler(b.identite, 'studio/messages/index.get'))
    const lecture = await appeler(a.identite, 'studio/messages/[id]/lu.post', { params: { id: messageA }, corps: {} })

    expect(JSON.stringify(listeB)).not.toContain(messageA)
    expect(lecture.status).toBe(200)
    expect(((await instantane(messages, messageA)) as { lu_le: string | null }).lu_le).not.toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------
// Indisponibilités
// ---------------------------------------------------------------------------------------------
describe('indisponibilités : B face à la fermeture de A', () => {
  let indisponibiliteA: string

  beforeEach(async () => {
    a = await cote('agenda-ind-a')
    b = await cote('agenda-ind-b')
    const creation = await appeler(a.identite, 'studio/agenda/indisponibilites/index.post', { corps: { date: '2099-06-15', raison: 'Congés de A' } })
    expect(creation.status).toBeLessThan(300)
    indisponibiliteA = (await lireIndisponibilites(a.ctx.vitrine.id))[0]!.id
  })

  it('should answer 404 INDISPONIBILITE_INTROUVABLE, like for an unknown id, when B deletes the closing of A, which stays', async () => {
    const avant = await instantane(indisponibilites, indisponibiliteA)

    const deAutrui = await appeler(b.identite, 'studio/agenda/indisponibilites/[id].delete', { params: { id: indisponibiliteA } })
    const surInconnu = await appeler(b.identite, 'studio/agenda/indisponibilites/[id].delete', { params: { id: inconnu() } })

    expect(deAutrui.status).toBe(STATUT_INTROUVABLE)
    expect(deAutrui.erreur?.code).toBe('INDISPONIBILITE_INTROUVABLE')
    expect(deAutrui).toEqual(surInconnu)
    expect(await instantane(indisponibilites, indisponibiliteA)).toEqual(avant)
  })

  it('should not list the closing of A for B, while A deletes its own (the route itself works)', async () => {
    const listeB = corpsDe<unknown>(await appeler(b.identite, 'studio/agenda/indisponibilites/index.get'))
    const suppression = await appeler(a.identite, 'studio/agenda/indisponibilites/[id].delete', { params: { id: indisponibiliteA } })

    expect(JSON.stringify(listeB)).not.toContain(indisponibiliteA)
    expect(suppression.status).toBe(SANS_CONTENU)
    expect(await instantane(indisponibilites, indisponibiliteA)).toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------
// Routes publiques qui reçoivent un identifiant de service : le chemin (vitrine) et l'identifiant doivent concorder
// ---------------------------------------------------------------------------------------------
describe('routes publiques : un service de A n’est jamais atteignable par le chemin de B', () => {
  function demain10hDouala(): string {
    const demain = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    return `${demain}T10:00:00+01:00`
  }

  beforeEach(async () => {
    a = await cote('agenda-pub-a')
    b = await cote('agenda-pub-b')
    for (let jour = 1; jour <= 7; jour += 1) await insererDisponibilite(a.ctx.vitrine.id, { jourSemaine: jour, debut: '08:00', fin: '18:00' })
    await insererDisponibilite(b.ctx.vitrine.id, { jourSemaine: 1, debut: '08:00', fin: '18:00' })
  })

  function corpsReservation(serviceId: string, ip?: string) {
    return { corps: { serviceId, debut: demain10hDouala(), ...CONTACT_PUBLIC, rappelEmail: false, paiementChoisi: 'sur_place' }, ip }
  }

  it('should answer 404 SERVICE_INTROUVABLE and write no reservation when a visitor books the service of A through the path of B', async () => {
    const avantA = await lireReservations(a.ctx.vitrine.id)
    const avantB = await lireReservations(b.ctx.vitrine.id)
    const emailsAvant = await compterEmailsTransactionnels()

    const croisee = await appeler(null, 'public/[username]/reservations/index.post', { params: { username: b.ctx.vitrine.username }, ...corpsReservation(a.ctx.service.id, '203.0.113.10') })
    const surInconnu = await appeler(null, 'public/[username]/reservations/index.post', { params: { username: b.ctx.vitrine.username }, ...corpsReservation(inconnu(), '203.0.113.11') })

    expect(croisee.status).toBe(STATUT_INTROUVABLE)
    expect(croisee.erreur?.code).toBe('SERVICE_INTROUVABLE')
    expect(croisee).toEqual(surInconnu)
    expect(await lireReservations(a.ctx.vitrine.id)).toEqual(avantA)
    expect(await lireReservations(b.ctx.vitrine.id)).toEqual(avantB)
    expect(await compterEmailsTransactionnels()).toBe(emailsAvant)
  })

  it('should book the service of A through the path of A (the route and the payload are valid: the refusal above is about ownership)', async () => {
    const reponse = await appeler(null, 'public/[username]/reservations/index.post', { params: { username: a.ctx.vitrine.username }, ...corpsReservation(a.ctx.service.id, '203.0.113.12') })

    expect(reponse.status).toBe(STATUT_CREE)
    expect(await lireReservations(a.ctx.vitrine.id)).toHaveLength(1)
    expect(await lireReservations(b.ctx.vitrine.id)).toHaveLength(0)
  })

  it('should answer 404 SERVICE_INTROUVABLE for the slots and the demande of the service of A asked through the path of B', async () => {
    const du = DEBUT_CRENEAU.toISOString().slice(0, 10)
    const creneaux = await appeler(null, 'public/[username]/creneaux/index.get', {
      params: { username: b.ctx.vitrine.username },
      query: `?service=${a.ctx.service.slug}&du=${du}&au=${du}`,
    })
    const demande = await appeler(null, 'public/[username]/demandes/index.post', {
      params: { username: b.ctx.vitrine.username },
      corps: { service: a.ctx.service.slug, ...CONTACT_PUBLIC },
      ip: '203.0.113.13',
    })

    expect(creneaux.status).toBe(STATUT_INTROUVABLE)
    expect(creneaux.erreur?.code).toBe('SERVICE_INTROUVABLE')
    expect(demande.status).toBe(STATUT_INTROUVABLE)
    expect(demande.erreur?.code).toBe('SERVICE_INTROUVABLE')
  })
})
