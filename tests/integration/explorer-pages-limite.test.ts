// Explorer : limite des pages HTML qui portent une chaîne de requête. Le rendu serveur appelle l'API en interne, hors de la limite de l'API : sans celle-ci, ces pages
// lanceraient tout leur SQL sans aucune borne. Vrai serveur HTTP (h3), vrai Redis ; nginx est simulé par la boucle locale et `X-Forwarded-For`.
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createApp, defineEventHandler, toNodeListener } from 'h3'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { EXPLORER_LIMITE_PAGES_PAR_MINUTE, EXPLORER_LIMITE_PAR_MINUTE } from '../../shared/explorer'
import middleware from '../../server/middleware/explorer-pages-limite'
import { redis } from '../../server/utils/redis'
import { fakeEvent } from '../support/h3'
import { appeler } from './support/notifications'
import { appelerExplorer } from './explorer-api-support'

const VISITEUR = '203.0.113.40'
const RECHERCHE = '/explorer/recherche?q=plombier'
const FENETRE_S = 60

let serveur: Server
let origine: string
beforeAll(async () => {
  const app = createApp().use(middleware).use(defineEventHandler(() => 'page rendue'))
  serveur = createServer(toNodeListener(app))
  await new Promise<void>((pret) => serveur.listen(0, '127.0.0.1', pret))
  origine = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`
})
afterAll(async () => {
  await new Promise((fini) => serveur.close(fini))
})
beforeEach(async () => {
  const cles = await redis.keys('limite:explorer*')
  if (cles.length > 0) await redis.del(...cles)
})

const visiter = (chemin: string, ip = VISITEUR): Promise<Response> => fetch(`${origine}${chemin}`, { headers: { 'x-forwarded-for': ip } })
/** Consomme toute la limite d'une adresse. */
async function epuiser(ip = VISITEUR): Promise<void> {
  for (let i = 0; i < EXPLORER_LIMITE_PAGES_PAR_MINUTE; i++) expect((await visiter(RECHERCHE, ip)).status, `requête ${i + 1}`).toBe(200)
}

describe('Limite des pages HTML d’Explorer', () => {
  it('should answer 429 with Retry-After past the limit, shared by the four pages, and leave other visitors alone', async () => {
    await epuiser()
    for (const chemin of [RECHERCHE, '/explorer/services?tri=prix-asc', '/explorer/professionnels?q=awa', '/explorer/realisations?page=2']) {
      const refus = await visiter(chemin)
      expect(refus.status, chemin).toBe(429)
      expect(Number(refus.headers.get('retry-after')), chemin).toBeGreaterThan(0)
      expect(Number(refus.headers.get('retry-after')), chemin).toBeLessThanOrEqual(FENETRE_S)
      expect(refus.headers.get('cache-control'), chemin).toBe('no-store')
      expect(await refus.text(), chemin).not.toContain('page rendue')
    }
    expect((await visiter(RECHERCHE, '203.0.113.41')).status).toBe(200)
  })

  it('should never limit a page without parameters, even for an address that reached the limit (search engines)', async () => {
    await epuiser()
    for (const page of ['recherche', 'services', 'professionnels', 'realisations']) expect((await visiter(`/explorer/${page}`)).status, page).toBe(200)
    expect((await visiter('/explorer')).status).toBe(200)
  })

  it('should not count a page without parameters', async () => {
    for (let i = 0; i < 5; i++) await visiter('/explorer/services')
    expect(await redis.keys('limite:explorer-pages:*')).toEqual([])
  })

  it('should never limit an internal Nitro call (socket without address), whatever its headers', async () => {
    for (let i = 0; i < EXPLORER_LIMITE_PAGES_PAR_MINUTE * 2; i++) {
      const event = fakeEvent({ url: RECHERCHE, headers: { 'x-forwarded-for': VISITEUR } })
      Object.defineProperty(event.node.req.socket, 'remoteAddress', { value: '', configurable: true })
      expect((await appeler(middleware, event)).status, `appel ${i + 1}`).toBe(200)
    }
    expect(await redis.keys('limite:explorer-pages:*')).toEqual([])
  })

  it('should count apart from the API: neither uses up the other', async () => {
    await epuiser()
    expect(await redis.keys('limite:explorer*')).toEqual([`limite:explorer-pages:${VISITEUR}`])
    for (let i = 0; i < EXPLORER_LIMITE_PAR_MINUTE; i++) expect((await appelerExplorer('accueil', {}, {}, { ip: VISITEUR })).status).toBe(200)
    expect((await appelerExplorer('accueil', {}, {}, { ip: VISITEUR })).status).toBe(429)
    await redis.del(`limite:explorer-pages:${VISITEUR}`)
    expect((await visiter(RECHERCHE)).status).toBe(200)
  })
})
