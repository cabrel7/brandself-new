import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { createApp, eventHandler, toWebHandler } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeEvent } from '../support/h3'
import { appeler } from './support/notifications'
import { creerVitrineExplorable, viderCompteurs } from './explorer-api-support'

// EXPLORER_PUBLIC=false : frein d'urgence. `/explorer/**` et `/api/explorer/**` répondent le MÊME 404 (middleware serveur), le sitemap d'Explorer est
// vide ; rien d'autre ne change. Le drapeau est lu par `explorerPublic()` (server/services/explorer/ferme.ts), ici piloté ; sa lecture de
// l'environnement est prouvée par tests/unit/explorer-ferme-env.test.ts.
const etat = vi.hoisted(() => ({ ouvert: true }))
vi.mock('../../server/services/explorer/ferme', async (original) => ({
  ...(await original<typeof import('../../server/services/explorer/ferme')>()),
  explorerPublic: () => etat.ouvert,
}))

beforeEach(async () => {
  etat.ouvert = true
  await viderCompteurs()
})

async function middleware(path: string) {
  const { default: handler } = await import('../../server/middleware/explorer-ferme')
  return appeler(handler, fakeEvent({ url: path }))
}
async function sitemap() {
  const { default: handler } = await import('../../server/api/__sitemap__/explorer.get')
  return appeler(handler, fakeEvent({ url: '/api/__sitemap__/explorer' }))
}

describe('EXPLORER_PUBLIC', () => {
  it('should let every path through when Explorer is open (the default)', async () => {
    for (const path of ['/explorer', '/explorer/categories/cardiologue', '/api/explorer/accueil', '/explorer/recherche?q=a', '/dr-cabrel', '/api/health']) {
      expect(await middleware(path), path).toMatchObject({ status: 200, code: undefined })
    }
  })

  it('should answer the same 404 on every /explorer and /api/explorer path when closed, and nothing else', async () => {
    etat.ouvert = false
    const fermes = ['/explorer', '/explorer/', '/explorer/categories/cardiologue', '/explorer/lieux/cm/douala', '/explorer/recherche?q=cardio', '/explorer/favoris', '/api/explorer/accueil', '/api/explorer/recherche?q=cardio', '/api/explorer/lieux/cm', '/EXPLORER/x', '/api/explorer', '/api/%65xplorer/accueil', '/explorer;x', '/api/explorer//']
    const reponses = await Promise.all(fermes.map(async (p) => [p, await middleware(p)] as const))
    for (const [path, reponse] of reponses) expect(reponse, path).toMatchObject({ status: 404 })
    expect(new Set(reponses.map(([, r]) => JSON.stringify([r.status, r.code, r.corps]))).size).toBe(1)
    for (const path of ['/dr-cabrel', '/explorers', '/api/health', '/api/explorer-x', '/studio', '/api/__sitemap__/explorer', '/api/__sitemap__/vitrines']) {
      expect(await middleware(path), path).toMatchObject({ status: 200 })
    }
  })

  it('should return an empty sitemap when closed, and the pages when open', async () => {
    for (let i = 0; i < 3; i++) await creerVitrineExplorable({ username: `pro-s${i}` })
    await viderCompteurs()
    expect(((await sitemap()).corps as { urls: unknown[] }).urls.length).toBeGreaterThan(1)
    etat.ouvert = false
    expect(await sitemap()).toMatchObject({ status: 200, corps: { urls: [] } })
  })

  it('should be registered in the Nitro middleware stack: found by the directory scan, it answers 404 BEFORE the route handler is reached', async () => {
    // Nitro enregistre comme middleware global chaque fichier de `server/middleware/`, par ordre alphabétique : même découverte ici, sur une pile h3 réelle.
    const dossier = resolve(__dirname, '../../server/middleware')
    const fichiers = readdirSync(dossier).filter((f) => /^explorer-ferme\.(ts|js)$/.test(f))
    expect(fichiers).toEqual(['explorer-ferme.ts'])
    const { default: middlewareExplorer } = await import('../../server/middleware/explorer-ferme')
    const route = vi.fn(() => 'route atteinte')
    const app = createApp()
    app.use(middlewareExplorer)
    app.use(eventHandler(route))
    const web = toWebHandler(app)

    etat.ouvert = false
    for (const chemin of ['/explorer', '/explorer/categories/cardiologue', '/api/explorer/accueil', '/api/explorer/recherche?q=cardio']) {
      const reponse = await web(new Request(`http://localhost${chemin}`))
      expect(reponse.status, chemin).toBe(404)
    }
    expect(route).not.toHaveBeenCalled()
    const autre = await web(new Request('http://localhost/dr-cabrel'))
    expect(await autre.text()).toBe('route atteinte')

    etat.ouvert = true
    expect((await web(new Request('http://localhost/api/explorer/accueil'))).status).toBe(200)
  })
})
