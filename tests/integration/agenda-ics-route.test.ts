import { describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { db } from '../../server/utils/db'
import { signAgendaIcsToken } from '../../server/utils/agenda-lien'
import { AGENDA_ICS_JETON_VALIDITE_HEURES } from '../../shared/agenda'
import { HEURE_MS } from '../../shared/temps'
import { DEBUT_CRENEAU, REFERENCE_AGENDA, creerContexteAgenda, expirerConfirmation, insererDisponibilite } from './support/agenda'
import { evenement } from './support/notifications'
import { reservationsService } from './support/modules'

// Routes réelles (handlers Nitro sur événements h3 réels) contre la vraie base : rien n'est mocké.

const VISITEUR = {
  nom: 'PERSONNE-SECRETE',
  email: 'secret-personnel@example.com',
  telephone: '+237699999999',
  note: 'MOTIF-MEDICAL-SECRET',
  paiementChoisi: 'sur_place' as const,
  rappelEmail: true,
}

async function reservationPour(username: string) {
  const { createReservation } = await reservationsService()
  const contexte = await creerContexteAgenda({ username })
  await insererDisponibilite(contexte.vitrine.id, { jourSemaine: 1, debut: '09:00', fin: '14:00' })
  const creee = await createReservation(
    username,
    { serviceSlug: contexte.service.slug, debut: DEBUT_CRENEAU.toISOString(), ...VISITEUR },
    REFERENCE_AGENDA,
  )
  // Les handlers lisent l'horloge réelle : la fenêtre du cookie (créée à la date de référence) est prolongée.
  await db.execute(sql`
    UPDATE reservations SET confirmation_expire_le = ${new Date(Date.now() + HEURE_MS)} WHERE id = ${creee.reservation.id}
  `)
  return { ...contexte, creee }
}

interface Resultat { status: number, code: string | undefined, corps: unknown, event: H3Event }

async function appelerIcs(username: string, query: string, cookie?: string): Promise<Resultat> {
  const { default: handler } = await import('../../server/api/public/[username]/confirmation/agenda.ics.get')
  const event = evenement({
    chemin: `/api/public/${username}/confirmation/agenda.ics${query}`,
    entetes: cookie === undefined ? {} : { cookie: `brandself_confirmation=${cookie}` },
  })
  event.context.params = { username }
  try {
    const corps = await handler(event)
    return { status: event.node.res.statusCode, code: undefined, corps, event }
  } catch (erreur) {
    const h3 = erreur as { statusCode?: number, data?: { code?: string } }
    return { status: h3.statusCode ?? -1, code: h3.data?.code, corps: undefined, event }
  }
}

function jeton(reservationId: string, now: Date = new Date()): string {
  return signAgendaIcsToken(reservationId, now)
}

describe('agenda.ics : lien signé', () => {
  it('should serve an inline text/calendar without any cookie when the token is valid, with no visitor data', async () => {
    const { vitrine, creee } = await reservationPour('ics-jeton-valide')

    const r = await appelerIcs(vitrine.username, `?t=${jeton(creee.reservation.id)}`)

    expect(r.status).toBe(200)
    const entete = (nom: string) => String(r.event.node.res.getHeader(nom))
    expect(entete('content-type')).toBe('text/calendar; charset=utf-8')
    expect(entete('content-disposition')).toBe('inline; filename="reservation-jesuis.pro.ics"')
    expect(entete('cache-control')).toBe('no-store')
    expect(entete('x-content-type-options')).toBe('nosniff')
    const ics = String(r.corps)
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain(creee.reservation.id)
    for (const pii of [VISITEUR.nom, VISITEUR.email, VISITEUR.telephone, VISITEUR.note]) expect(ics).not.toContain(pii)
  })

  it('should still serve the token link after the 30-minute confirmation window has closed', async () => {
    const { vitrine, creee } = await reservationPour('ics-apres-fenetre')
    await expirerConfirmation(creee.reservation.id)
    const r = await appelerIcs(vitrine.username, `?t=${jeton(creee.reservation.id)}`)
    expect(r.status).toBe(200)
  })

  it('should keep the cookie as a fallback when `t` is absent', async () => {
    const { vitrine, creee } = await reservationPour('ics-cookie-repli')
    const r = await appelerIcs(vitrine.username, '', creee.confirmation.token)
    expect(r.status).toBe(200)
    expect(String(r.event.node.res.getHeader('content-disposition'))).toContain('inline')
  })

  it('should answer 404 without token nor cookie', async () => {
    const { vitrine } = await reservationPour('ics-sans-rien')
    const r = await appelerIcs(vitrine.username, '')
    expect(r.status).toBe(404)
    expect(r.code).toBe('CONFIRMATION_RESERVATION_INVALIDE')
  })

  it('should answer the same 404 for an expired token', async () => {
    const { vitrine, creee } = await reservationPour('ics-jeton-expire')
    const passe = new Date(Date.now() - (AGENDA_ICS_JETON_VALIDITE_HEURES + 1) * HEURE_MS)
    const r = await appelerIcs(vitrine.username, `?t=${jeton(creee.reservation.id, passe)}`)
    expect(r.status).toBe(404)
    expect(r.code).toBe('CONFIRMATION_RESERVATION_INVALIDE')
  })

  it('should answer the same 404 for a tampered or malformed token, and not fall back on a valid cookie', async () => {
    const { vitrine, creee } = await reservationPour('ics-jeton-falsifie')
    const valide = jeton(creee.reservation.id)
    const alteree = `${valide.slice(0, -3)}${valide.endsWith('AAA') ? 'BBB' : 'AAA'}`
    for (const t of [alteree, 'nimporte-quoi']) {
      const r = await appelerIcs(vitrine.username, `?t=${t}`, creee.confirmation.token)
      expect(r.status).toBe(404)
      expect(r.code).toBe('CONFIRMATION_RESERVATION_INVALIDE')
    }
  })

  it('should answer the same 404 for a valid token used on another vitrine path', async () => {
    const a = await reservationPour('ics-vitrine-a')
    const b = await creerContexteAgenda({ username: 'ics-vitrine-b' })
    const r = await appelerIcs(b.vitrine.username, `?t=${jeton(a.creee.reservation.id)}`)
    expect(r.status).toBe(404)
    expect(r.code).toBe('CONFIRMATION_RESERVATION_INVALIDE')
  })

  it('should answer the same 404 for a validly signed token of an unknown reservation', async () => {
    const { vitrine } = await reservationPour('ics-inconnue')
    const r = await appelerIcs(vitrine.username, `?t=${jeton('00000000-0000-4000-8000-000000000000')}`)
    expect(r.status).toBe(404)
    expect(r.code).toBe('CONFIRMATION_RESERVATION_INVALIDE')
  })
})

describe('confirmation : agendaIcsUrl', () => {
  it('should expose a relative signed URL that the ICS route accepts without cookie', async () => {
    const { vitrine, creee } = await reservationPour('ics-url-dto')
    const { default: handler } = await import('../../server/api/public/[username]/confirmation/index.get')
    const event = evenement({
      chemin: `/api/public/${vitrine.username}/confirmation`,
      entetes: { cookie: `brandself_confirmation=${creee.confirmation.token}` },
    })
    event.context.params = { username: vitrine.username }
    const dto = await handler(event) as { agendaIcsUrl: string }

    expect(dto.agendaIcsUrl.startsWith(`/api/public/${vitrine.username}/confirmation/agenda.ics?t=`)).toBe(true)
    const r = await appelerIcs(vitrine.username, dto.agendaIcsUrl.slice(dto.agendaIcsUrl.indexOf('?')))
    expect(r.status).toBe(200)
  })
})
