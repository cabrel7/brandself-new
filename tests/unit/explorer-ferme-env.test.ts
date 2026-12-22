import { afterEach, describe, expect, it, vi } from 'vitest'

// `explorerPublic()` lit EXPLORER_PUBLIC dans la configuration validée (jamais process.env directement) : ouvert par défaut.
const BASE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  NUXT_BETTER_AUTH_SECRET: 'secret-de-test-au-moins-trente-deux-caracteres',
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

async function lire(valeur: string | undefined): Promise<boolean> {
  vi.resetModules()
  for (const [cle, v] of Object.entries(BASE)) vi.stubEnv(cle, v)
  if (valeur === undefined) vi.stubEnv('EXPLORER_PUBLIC', '')
  else vi.stubEnv('EXPLORER_PUBLIC', valeur)
  const { explorerPublic } = await import('../../server/services/explorer/ferme')
  return explorerPublic()
}

describe('explorerPublic', () => {
  it('should be open by default and when set to true', async () => {
    expect(await lire(undefined)).toBe(true)
    expect(await lire('true')).toBe(true)
  })
  it('should be closed when EXPLORER_PUBLIC=false', async () => {
    expect(await lire('false')).toBe(false)
  })
})

describe('estCheminExplorer', () => {
  it('should match /explorer, /api/explorer and their sub-paths only, whatever the case, trailing slash, query or encoding', async () => {
    const { estCheminExplorer } = await import('../../server/services/explorer/ferme')
    for (const p of ['/explorer', '/explorer/', '/Explorer/x', '/explorer?x=1', '/explorer/categories/a', '/api/explorer', '/api/explorer/accueil', '/api/%65xplorer/a', '//explorer', '/explorer/./x', '/api//explorer/a']) {
      expect(estCheminExplorer(p), p).toBe(true)
    }
    for (const p of ['/', '/explorers', '/explorer-x', '/api/explorers', '/api/__sitemap__/explorer', '/dr-cabrel/explorer', '/studio', '/api/health']) {
      expect(estCheminExplorer(p), p).toBe(false)
    }
  })
})
