import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { env } from '../../shared/env'
import { AGENDA_ICS_HKDF_INFO, AGENDA_ICS_JETON_VALIDITE_HEURES, AGENDA_ICS_PARAM_JETON } from '../../shared/agenda'
import { schemaAgendaIcsJeton } from '../../shared/schemas/agenda'
import { HEURE_MS, MS_PAR_SECONDE } from '../../shared/temps'

// Jeton stateless du lien « Ajouter à mon agenda » : `base64url(<reservationId>.<expirationEpochS>).base64url(HMAC)`.
// Un transfert vers l'application Calendrier (iPhone) n'emporte aucun cookie : le jeton EST l'autorisation, limitée à
// l'événement (jamais aux données du visiteur). Toute forme inutilisable (format, signature, expiration) renvoie
// `null` : l'appelant répond une 404 uniforme, aucun oracle.

const ALGORITHME_HMAC = 'sha256'
const LONGUEUR_CLE_OCTETS = 32
const SEPARATEUR = '.'
const schemaIdReservation = z.uuid()
const schemaExpiration = z.string().regex(/^\d{1,12}$/)

let cleSignature: Buffer | undefined

/** HKDF-SHA256 (sel vide) du secret de sessions avec un label dédié : la clé brute du secret ne signe jamais. */
function getCleSignature(): Buffer {
  cleSignature ??= Buffer.from(
    hkdfSync('sha256', env.NUXT_BETTER_AUTH_SECRET, Buffer.alloc(0), AGENDA_ICS_HKDF_INFO, LONGUEUR_CLE_OCTETS),
  )
  return cleSignature
}

function signer(charge: string): Buffer {
  return createHmac(ALGORITHME_HMAC, getCleSignature()).update(charge).digest()
}

export function signAgendaIcsToken(reservationId: string, now: Date): string {
  const expiration = Math.floor((now.getTime() + AGENDA_ICS_JETON_VALIDITE_HEURES * HEURE_MS) / MS_PAR_SECONDE)
  const charge = Buffer.from(`${reservationId}${SEPARATEUR}${expiration}`, 'utf8').toString('base64url')
  return `${charge}${SEPARATEUR}${signer(charge).toString('base64url')}`
}

/** Identifiant de réservation du jeton s'il est de forme valide, signé par nous et non expiré ; sinon `null`. */
export function verifyAgendaIcsToken(jeton: unknown, now: Date): string | null {
  const forme = schemaAgendaIcsJeton.safeParse(jeton)
  if (!forme.success) return null
  const [charge, signature] = forme.data.split(SEPARATEUR)
  if (charge === undefined || signature === undefined) return null

  const attendue = signer(charge)
  const recue = Buffer.from(signature, 'base64url')
  // La longueur est publique : contrôlée avant, timingSafeEqual lève une RangeError sinon.
  const memeSignature = recue.byteLength === attendue.byteLength && timingSafeEqual(recue, attendue)
  // base64url non canonique (bits de bourrage non nuls) : décodé à l'identique par Node, refusé ici.
  if (!memeSignature || recue.toString('base64url') !== signature) return null

  const [id, expiration, reste] = Buffer.from(charge, 'base64url').toString('utf8').split(SEPARATEUR)
  if (id === undefined || expiration === undefined || reste !== undefined) return null
  if (!schemaIdReservation.safeParse(id).success || !schemaExpiration.safeParse(expiration).success) return null
  if (Math.floor(now.getTime() / MS_PAR_SECONDE) > Number(expiration)) return null
  return id
}

/** Chemin RELATIF (même origine) du fichier d'agenda d'une réservation, avec son jeton signé. */
export function buildAgendaIcsUrl(username: string, reservationId: string, now: Date): string {
  const jeton = signAgendaIcsToken(reservationId, now)
  return `/api/public/${encodeURIComponent(username)}/confirmation/agenda.ics?${AGENDA_ICS_PARAM_JETON}=${jeton}`
}
