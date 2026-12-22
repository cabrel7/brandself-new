import { describe, expect, it } from 'vitest'
import type { AccueilExplorerDTO } from '../../shared/dto/explorer'
import { EXPLORER_COMPTEURS_CLE } from '../../shared/explorer'
import { redis } from '../../server/utils/redis'
import { unpublishVitrine } from '../../server/services/vitrines'
import { invaliderCompteursExplorer } from '../../server/services/explorer/compteurs'
import { appelerExplorer, creerVitrineExplorable } from './explorer-api-support'

// Les compteurs sont mis en cache 120 s : une action qui change la visibilité d'une vitrine les invalide (ni masquage tardif, ni apparition tardive).

async function nombreSante(): Promise<number | undefined> {
  const accueil = (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
  return accueil.domaines.find((d) => d.slug === 'sante')?.nombre
}

describe('fraîcheur des compteurs', () => {
  it('should drop a vitrine from the counters as soon as its owner unpublishes it, without waiting for the cache to expire', async () => {
    const vitrines = [await creerVitrineExplorable({ username: 'pro-f1' }), await creerVitrineExplorable({ username: 'pro-f2' }), await creerVitrineExplorable({ username: 'pro-f3' })]
    expect(await nombreSante()).toBe(3)
    expect(await redis.exists(EXPLORER_COMPTEURS_CLE)).toBe(1)
    await unpublishVitrine(vitrines[0]!.userId)
    expect(await redis.exists(EXPLORER_COMPTEURS_CLE)).toBe(0)
    expect(await nombreSante()).toBe(2)
  })

  it('should not fail when Redis cannot delete the key (journalised, silent)', async () => {
    const original = redis.del.bind(redis)
    ;(redis as { del: unknown }).del = () => Promise.reject(new Error('panne simulée'))
    try {
      await expect(invaliderCompteursExplorer()).resolves.toBeUndefined()
    } finally {
      ;(redis as { del: unknown }).del = original
    }
  })
})
