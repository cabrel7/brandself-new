export const OTP_LIMIT_IP = 10
export const OTP_LIMIT_IDENTIFIER = 1
export const OTP_WINDOW_SECONDS = 60

export type OtpLimitVerdict =
  | { allowed: true }
  | { allowed: false; message: string }

export function checkOtpLimit(ipCount: number, identifierCount: number): OtpLimitVerdict {
  if (identifierCount > OTP_LIMIT_IDENTIFIER) {
    return {
      allowed: false,
      message: `Un code vient d'être envoyé. Le renvoi est possible dans ${OTP_WINDOW_SECONDS} secondes.`,
    }
  }
  if (ipCount > OTP_LIMIT_IP) {
    return {
      allowed: false,
      message: 'Trop de tentatives. Patientez une minute avant de recommencer.',
    }
  }
  return { allowed: true }
}

// Vérification d'un code de connexion. Better Auth invalide un code après 3 essais (`allowedAttempts`), mais rien ne borne le
// nombre de codes demandés puis essayés : ces plafonds bornent le TOTAL des tentatives de vérification.
// Les e2e se connectent une fois par spec : les plafonds par IP restent larges pour ne pas gêner un poste partagé.
export const OTP_VERIF_LIMIT_IDENTIFIER_FENETRE = 10
export const OTP_VERIF_FENETRE_SECONDS = 15 * 60
export const OTP_VERIF_LIMIT_IDENTIFIER_JOUR = 30
export const OTP_VERIF_JOUR_SECONDS = 24 * 60 * 60
export const OTP_VERIF_LIMIT_IP = 120

export interface OtpVerificationCompteurs {
  ip: number
  identifiantFenetre: number
  identifiantJour: number
}

const MESSAGE_VERIFICATION_TROP_D_ESSAIS = 'Trop d’essais. Patientez un moment avant de recommencer, ou demandez un nouveau code plus tard.'

export function checkOtpVerificationLimit(compteurs: OtpVerificationCompteurs): OtpLimitVerdict {
  if (
    compteurs.identifiantFenetre > OTP_VERIF_LIMIT_IDENTIFIER_FENETRE
    || compteurs.identifiantJour > OTP_VERIF_LIMIT_IDENTIFIER_JOUR
    || compteurs.ip > OTP_VERIF_LIMIT_IP
  ) {
    return { allowed: false, message: MESSAGE_VERIFICATION_TROP_D_ESSAIS }
  }
  return { allowed: true }
}
