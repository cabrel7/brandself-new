import { getQuery, setResponseHeaders } from 'h3'
import { defineApiHandler } from '#server/utils/api'
import { readParamsWith } from '#server/utils/validation'
import { getConfirmationCookie } from '#server/utils/confirmation-cookie'
import { verifyAgendaIcsToken } from '#server/utils/agenda-lien'
import { NotFoundError } from '#server/exceptions/http'
import { buildReservationIcs } from '#server/services/agenda-ics'
import { getReservationConfirmation, getReservationConfirmationById } from '#server/services/reservations'
import { AGENDA_ICS_PARAM_JETON } from '#shared/agenda'
import { schemaConfirmationToken, schemaPublicUsernameParams } from '#shared/schemas/agenda'

const CODE_INVALIDE = 'CONFIRMATION_RESERVATION_INVALIDE'

export default defineApiHandler(async (event) => {
  const { username } = readParamsWith(event, schemaPublicUsernameParams)
  const now = new Date()
  const jeton: unknown = getQuery(event)[AGENDA_ICS_PARAM_JETON]
  let confirmation
  if (jeton === undefined) {
    // Repli : cookie de confirmation (navigateur qui le porte).
    const parsed = schemaConfirmationToken.safeParse(getConfirmationCookie(event))
    if (!parsed.success) throw new NotFoundError(CODE_INVALIDE)
    confirmation = await getReservationConfirmation(parsed.data, now, username)
  } else {
    // `t` prioritaire : un jeton invalide ne retombe pas sur le cookie. Toute cause d'échec = même 404 (aucun oracle).
    const reservationId = verifyAgendaIcsToken(jeton, now)
    if (reservationId === null) throw new NotFoundError(CODE_INVALIDE)
    try {
      confirmation = await getReservationConfirmationById(reservationId, username)
    } catch (erreur) {
      if (erreur instanceof NotFoundError) throw new NotFoundError(CODE_INVALIDE)
      throw erreur
    }
  }
  const cancelled = confirmation.reservation.statut === 'annulee'
  const ics = buildReservationIcs({
    reservationId: confirmation.reservation.id,
    sequence: cancelled ? 1 : 0,
    method: cancelled ? 'CANCEL' : 'REQUEST',
    generatedAt: now,
    debut: confirmation.reservation.debut,
    fin: confirmation.reservation.fin,
    serviceTitle: confirmation.service.titre,
    location: [confirmation.vitrine.metier, confirmation.vitrine.ville].filter(Boolean).join(', '),
  })
  // `inline` : sur iPhone, un ICS servi en ligne ouvre directement « Ajouter au calendrier ».
  setResponseHeaders(event, {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'inline; filename="reservation-jesuis.pro.ics"',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  return ics
})
