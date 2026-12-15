import { describe, expect, it } from 'vitest'
import {
  OTP_VERIF_LIMIT_IDENTIFIER_FENETRE,
  OTP_VERIF_LIMIT_IDENTIFIER_JOUR,
  OTP_VERIF_LIMIT_IP,
  checkOtpVerificationLimit,
} from '../../shared/limiteur'
import { lireIdentifiant } from '../../server/services/otp/identifiant-otp'

// Vérification d'un code de connexion : Better Auth invalide un code après 3 essais, mais rien ne bornait le nombre de codes
// qu'on peut demander puis tenter. Les plafonds ci-dessous bornent le total des tentatives par identifiant et par IP.

const SOUS_LES_PLAFONDS = { ip: 1, identifiantFenetre: 1, identifiantJour: 1 }

describe('checkOtpVerificationLimit', () => {
  it('should allow attempts under every ceiling', () => {
    expect(checkOtpVerificationLimit(SOUS_LES_PLAFONDS).allowed).toBe(true)
  })

  it('should allow exactly the ceiling and refuse the next attempt per identifier (15-minute window)', () => {
    expect(checkOtpVerificationLimit({ ...SOUS_LES_PLAFONDS, identifiantFenetre: OTP_VERIF_LIMIT_IDENTIFIER_FENETRE }).allowed).toBe(true)
    const verdict = checkOtpVerificationLimit({ ...SOUS_LES_PLAFONDS, identifiantFenetre: OTP_VERIF_LIMIT_IDENTIFIER_FENETRE + 1 })
    expect(verdict.allowed).toBe(false)
  })

  it('should refuse past the daily ceiling per identifier even when the 15-minute window is clear', () => {
    expect(checkOtpVerificationLimit({ ...SOUS_LES_PLAFONDS, identifiantJour: OTP_VERIF_LIMIT_IDENTIFIER_JOUR }).allowed).toBe(true)
    expect(checkOtpVerificationLimit({ ...SOUS_LES_PLAFONDS, identifiantJour: OTP_VERIF_LIMIT_IDENTIFIER_JOUR + 1 }).allowed).toBe(false)
  })

  it('should refuse past the per-IP ceiling', () => {
    expect(checkOtpVerificationLimit({ ...SOUS_LES_PLAFONDS, ip: OTP_VERIF_LIMIT_IP }).allowed).toBe(true)
    expect(checkOtpVerificationLimit({ ...SOUS_LES_PLAFONDS, ip: OTP_VERIF_LIMIT_IP + 1 }).allowed).toBe(false)
  })

  it('should give a message that neither reveals the account nor the exact ceiling', () => {
    const verdict = checkOtpVerificationLimit({ ...SOUS_LES_PLAFONDS, identifiantFenetre: OTP_VERIF_LIMIT_IDENTIFIER_FENETRE + 1 })
    expect(verdict.allowed).toBe(false)
    if (!verdict.allowed) {
      expect(verdict.message).toMatch(/essais|tentatives/i)
      expect(verdict.message).not.toMatch(/\d{2,}/)
    }
  })

  it('should keep the daily ceiling above the 15-minute ceiling (a real user is never blocked by the day first)', () => {
    expect(OTP_VERIF_LIMIT_IDENTIFIER_JOUR).toBeGreaterThan(OTP_VERIF_LIMIT_IDENTIFIER_FENETRE)
  })
})

describe('lireIdentifiant', () => {
  it('should read the field Better Auth reads for each route, never another one', () => {
    const corps = JSON.stringify({ email: 'faux@exemple.test', phoneNumber: '+237600000000', newEmail: 'nouveau@exemple.test' })
    expect(lireIdentifiant(corps, '/api/auth/phone-number/verify')).toBe('+237600000000')
    expect(lireIdentifiant(corps, '/api/auth/sign-in/email-otp')).toBe('faux@exemple.test')
    expect(lireIdentifiant(corps, '/api/auth/email-otp/change-email')).toBe('nouveau@exemple.test')
  })

  it('should return undefined for an invalid body, a non-string field or an unknown route', () => {
    expect(lireIdentifiant('pas du json', '/api/auth/sign-in/email-otp')).toBeUndefined()
    expect(lireIdentifiant(JSON.stringify({ email: 42 }), '/api/auth/sign-in/email-otp')).toBeUndefined()
    expect(lireIdentifiant(JSON.stringify({ email: '  ' }), '/api/auth/sign-in/email-otp')).toBeUndefined()
    expect(lireIdentifiant(JSON.stringify({ email: 'a@b.test' }), '/api/auth/inconnue')).toBeUndefined()
  })
})
