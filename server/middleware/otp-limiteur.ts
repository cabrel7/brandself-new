import { createHash } from 'node:crypto'
import { cheminNormalise } from '../../shared/admin'
import { OTP_WINDOW_SECONDS, checkOtpLimit } from '../../shared/limiteur'
import { getClientIp } from '../utils/client-ip'
import { redis } from '../utils/redis'
import { lireIdentifiant } from '../services/otp/identifiant-otp'
import { limiterVerificationOtp } from '../services/otp/limite-verification'

const OTP_PATHS = new Set([
  '/api/auth/email-otp/send-verification-otp',
  '/api/auth/phone-number/send-otp',
])

// Routes qui VÉRIFIENT un code (connexion, confirmation d'adresse ou de numéro) : plafonds propres, voir
// server/services/otp/limite-verification.ts. Better Auth limite déjà à 3 essais par code, pas le nombre de codes essayés.
const OTP_VERIFICATION_PATHS = new Set([
  '/api/auth/sign-in/email-otp',
  '/api/auth/email-otp/verify-email',
  '/api/auth/email-otp/check-verification-otp',
  '/api/auth/phone-number/verify',
  // Autres routes de Better Auth qui consomment un code : sans elles, un code de réinitialisation ou de changement
  // d'adresse serait un second chemin pour deviner des codes (demandes illimitées × 3 essais).
  '/api/auth/email-otp/reset-password',
  '/api/auth/email-otp/change-email',
  '/api/auth/phone-number/reset-password',
])

interface EventWithWeb {
  web?: { request?: Request; [key: string]: unknown }
}

export default defineEventHandler(async (event) => {
  // Chemin normalisé (sans requête ni ancre, sans `//` ni `/./`) : `…/send-verification-otp?x` ne contourne plus la limite.
  const chemin = cheminNormalise(event.path)
  if (event.method !== 'POST' || chemin === null || !(OTP_PATHS.has(chemin) || OTP_VERIFICATION_PATHS.has(chemin))) {
    return
  }

  // Read the body once, then republish it for Better Auth:
  // toWebRequest builds a Request on the raw request stream, which this read
  // consumes (otherwise: « Response body object should not be disturbed »).
  const rawBody = await readRawBody(event).catch(() => null)
  let identifier: string | undefined
  if (typeof rawBody === 'string') {
    identifier = lireIdentifiant(rawBody, chemin)
    const headers = new Headers()
    for (const [key, value] of Object.entries(event.node.req.headers)) {
      if (value === undefined) {
        continue
      }
      if (Array.isArray(value)) {
        for (const element of value) {
          headers.append(key, element)
        }
      } else {
        headers.set(key, value)
      }
    }
    const ev = event as unknown as EventWithWeb
    ev.web = {
      ...ev.web,
      request: new Request(getRequestURL(event), {
        method: 'POST',
        headers,
        body: rawBody,
      }),
    }
  }

  const ip = getClientIp(event)

  if (OTP_VERIFICATION_PATHS.has(chemin)) {
    const verdictVerification = await limiterVerificationOtp(ip, identifier)
    if (!verdictVerification.allowed) {
      throw createError({ statusCode: 429, statusMessage: verdictVerification.message })
    }
    return
  }

  const [ipCount, identifierCount] = await Promise.all([
    increment(`otp:ip:${ip}`),
    identifier
      ? increment(`otp:id:${createHash('sha256').update(identifier.trim().toLowerCase()).digest('hex')}`)
      : Promise.resolve(0),
  ])

  const verdict = checkOtpLimit(ipCount, identifierCount)
  if (!verdict.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: verdict.message,
    })
  }
})

async function increment(key: string): Promise<number> {
  const count = await redis.incr(key)
  if (count === 1) {
    await redis.expire(key, OTP_WINDOW_SECONDS)
  }
  return count
}
