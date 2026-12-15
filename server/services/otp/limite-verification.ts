import { createHash } from 'node:crypto'
import {
  OTP_VERIF_FENETRE_SECONDS,
  OTP_VERIF_JOUR_SECONDS,
  checkOtpVerificationLimit,
} from '../../../shared/limiteur'
import type { OtpLimitVerdict } from '../../../shared/limiteur'
import { redis } from '../../utils/redis'

// Les clés gardent les préfixes `otp:ip:` et `otp:id:` : les helpers e2e qui remettent les gardes d'envoi à zéro
// (e2e/helpers/admin.ts, session.ts) couvrent ainsi les compteurs de vérification.
const PREFIXE_IP = 'otp:ip:verif:'
const PREFIXE_IDENTIFIANT_FENETRE = 'otp:id:verif15m:'
const PREFIXE_IDENTIFIANT_JOUR = 'otp:id:verifjour:'

/** Empreinte de l'identifiant : jamais d'adresse ni de numéro en clair dans Redis. */
function empreinte(identifiant: string): string {
  return createHash('sha256').update(identifiant.trim().toLowerCase()).digest('hex')
}

async function incrementer(cle: string, fenetreSecondes: number): Promise<number> {
  const compteur = await redis.incr(cle)
  // Une clé sans TTL (arrêt entre INCR et EXPIRE) reçoit son TTL à la tentative suivante : jamais de blocage permanent.
  if (compteur === 1 || (await redis.ttl(cle)) < 0) await redis.expire(cle, fenetreSecondes)
  return compteur
}

/**
 * Compte une tentative de vérification de code et rend le verdict. Appelée AVANT Better Auth : le résultat de la tentative
 * n'est pas connu, toute tentative compte (réussie ou non), ce qui reste large pour un vrai utilisateur.
 * Sans identifiant lisible dans la requête, seul le plafond par IP s'applique.
 */
export async function limiterVerificationOtp(ip: string, identifiant: string | undefined): Promise<OtpLimitVerdict> {
  const [ipCount, identifiantFenetre, identifiantJour] = await Promise.all([
    incrementer(`${PREFIXE_IP}${ip}`, OTP_VERIF_FENETRE_SECONDS),
    identifiant ? incrementer(`${PREFIXE_IDENTIFIANT_FENETRE}${empreinte(identifiant)}`, OTP_VERIF_FENETRE_SECONDS) : Promise.resolve(0),
    identifiant ? incrementer(`${PREFIXE_IDENTIFIANT_JOUR}${empreinte(identifiant)}`, OTP_VERIF_JOUR_SECONDS) : Promise.resolve(0),
  ])
  return checkOtpVerificationLimit({ ip: ipCount, identifiantFenetre, identifiantJour })
}
