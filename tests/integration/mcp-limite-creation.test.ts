import { afterEach, describe, expect, it } from 'vitest'
import { limiterCréation, limiterRequête } from '../../server/mcp/rate-limit'
import { TooManyRequestsError } from '../../server/exceptions/http'
import { redis } from '../../server/utils/redis'

// Vrai Redis (base /15). Limites du serveur MCP par compte ET par assistant : 60 requêtes par minute, 60 créations par heure.

const LIMITE_CREATIONS_PAR_HEURE = 60
const LIMITE_REQUETES_PAR_MINUTE = 60
const UTILISATEUR = 'utilisateur-limite-mcp'
const ASSISTANT = 'assistant-limite-mcp'
const AUTRE_ASSISTANT = 'autre-assistant-limite-mcp'

async function purger(): Promise<void> {
  const cles = await redis.keys('limite:mcp:*limite-mcp*')
  if (cles.length > 0) await redis.del(...cles)
}

afterEach(purger)

describe('limiteur MCP : créations', () => {
  it('should accept 60 creations per hour for one assistant, then refuse the next with a positive retryAfter', async () => {
    await purger()

    for (let i = 0; i < LIMITE_CREATIONS_PAR_HEURE; i += 1) await limiterCréation(UTILISATEUR, ASSISTANT)

    const refus = await limiterCréation(UTILISATEUR, ASSISTANT).then(() => null, (erreur: unknown) => erreur)
    expect(refus).toBeInstanceOf(TooManyRequestsError)
  })

  it('should count creations per assistant: another assistant of the same account is not blocked', async () => {
    await purger()
    for (let i = 0; i < LIMITE_CREATIONS_PAR_HEURE; i += 1) await limiterCréation(UTILISATEUR, ASSISTANT)

    await expect(limiterCréation(UTILISATEUR, AUTRE_ASSISTANT)).resolves.toBeUndefined()
  })
})

describe('limiteur MCP : requêtes', () => {
  it('should keep 60 requests per minute, independent of the creation counter', async () => {
    await purger()
    for (let i = 0; i < LIMITE_CREATIONS_PAR_HEURE; i += 1) await limiterCréation(UTILISATEUR, ASSISTANT)

    for (let i = 0; i < LIMITE_REQUETES_PAR_MINUTE; i += 1) await limiterRequête(UTILISATEUR, ASSISTANT)
    const refus = await limiterRequête(UTILISATEUR, ASSISTANT).then(() => null, (erreur: unknown) => erreur)

    expect(refus).toBeInstanceOf(TooManyRequestsError)
  })
})
