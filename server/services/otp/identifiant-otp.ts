// Identifiant (adresse ou numéro) d'une requête de code : pur, sans Redis, pour être testé seul.

type ChampIdentifiant = 'email' | 'newEmail' | 'phoneNumber'

// Champ lu par Better Auth pour CHAQUE route : on compte sur le même champ que lui. Lire `email ?? phoneNumber` pour
// toutes les routes laissait un attaquant varier un champ `email` factice sur `/phone-number/verify` (champ ignoré par
// Better Auth) pour changer d'identifiant à chaque essai et contourner le compteur du vrai numéro.
const CHAMP_IDENTIFIANT: Record<string, ChampIdentifiant> = {
  '/api/auth/email-otp/send-verification-otp': 'email',
  '/api/auth/phone-number/send-otp': 'phoneNumber',
  '/api/auth/sign-in/email-otp': 'email',
  '/api/auth/email-otp/verify-email': 'email',
  '/api/auth/email-otp/check-verification-otp': 'email',
  '/api/auth/email-otp/reset-password': 'email',
  '/api/auth/email-otp/change-email': 'newEmail',
  '/api/auth/phone-number/verify': 'phoneNumber',
  '/api/auth/phone-number/reset-password': 'phoneNumber',
}

/** Identifiant lisible dans un corps JSON, sous le champ que Better Auth lit pour cette route ; `undefined` sinon. */
export function lireIdentifiant(rawBody: string, chemin: string): string | undefined {
  const champ = CHAMP_IDENTIFIANT[chemin]
  if (champ === undefined) return undefined
  try {
    const body: unknown = JSON.parse(rawBody)
    if (typeof body !== 'object' || body === null) return undefined
    const valeur = (body as Partial<Record<ChampIdentifiant, unknown>>)[champ]
    return typeof valeur === 'string' && valeur.trim() !== '' ? valeur : undefined
  } catch {
    return undefined
  }
}
