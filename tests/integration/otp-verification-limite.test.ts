import { afterEach, describe, expect, it } from 'vitest'
import {
  OTP_VERIF_LIMIT_IDENTIFIER_FENETRE,
  OTP_VERIF_LIMIT_IDENTIFIER_JOUR,
  OTP_VERIF_LIMIT_IP,
} from '../../shared/limiteur'
import { limiterVerificationOtp } from '../../server/services/otp/limite-verification'
import { redis } from '../../server/utils/redis'

// Vrai Redis (base /15) : on prouve le comptage réel, pas un double.

const IP = '203.0.113.50'
const AUTRE_IP = '203.0.113.51'
const IDENTIFIANT = 'verif-limite@exemple.test'
const AUTRE_IDENTIFIANT = 'autre-verif-limite@exemple.test'

async function purger(): Promise<void> {
  const cles = await redis.keys('otp:*verif*')
  if (cles.length > 0) await redis.del(...cles)
}

afterEach(purger)

describe('limiterVerificationOtp (Redis réel)', () => {
  it('should accept the ceiling of attempts per identifier, then refuse the next one', async () => {
    await purger()
    for (let i = 0; i < OTP_VERIF_LIMIT_IDENTIFIER_FENETRE; i += 1) {
      expect((await limiterVerificationOtp(`${IP}`, IDENTIFIANT)).allowed, `tentative ${i + 1}`).toBe(true)
    }
    expect((await limiterVerificationOtp(IP, IDENTIFIANT)).allowed).toBe(false)
  })

  it('should not block another identifier when one is blocked', async () => {
    await purger()
    for (let i = 0; i <= OTP_VERIF_LIMIT_IDENTIFIER_FENETRE; i += 1) await limiterVerificationOtp(IP, IDENTIFIANT)

    expect((await limiterVerificationOtp(AUTRE_IP, AUTRE_IDENTIFIANT)).allowed).toBe(true)
  })

  it('should refuse past the per-IP ceiling across different identifiers', async () => {
    await purger()
    for (let i = 0; i < OTP_VERIF_LIMIT_IP; i += 1) {
      expect((await limiterVerificationOtp(IP, `id-${i}@exemple.test`)).allowed, `tentative ${i + 1}`).toBe(true)
    }
    expect((await limiterVerificationOtp(IP, 'id-final@exemple.test')).allowed).toBe(false)
  })

  it('should apply the daily ceiling when the 15-minute counter has been reset', async () => {
    await purger()
    for (let i = 0; i < OTP_VERIF_LIMIT_IDENTIFIER_JOUR; i += 1) {
      await limiterVerificationOtp(`198.51.100.${i % 200}`, IDENTIFIANT)
      // Simule la fin de la fenêtre de 15 minutes : seul le plafond du jour reste.
      const cles = await redis.keys('otp:id:verif15m:*')
      if (cles.length > 0) await redis.del(...cles)
    }
    expect((await limiterVerificationOtp('192.0.2.1', IDENTIFIANT)).allowed).toBe(false)
  })

  it('should store identifiers hashed, never in clear', async () => {
    await purger()
    await limiterVerificationOtp(IP, IDENTIFIANT)

    const cles = await redis.keys('otp:*')
    expect(cles.length).toBeGreaterThan(0)
    expect(cles.some((cle) => cle.includes(IDENTIFIANT))).toBe(false)
  })
})
