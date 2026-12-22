import { expect, test } from '@playwright/test'
import { clesLimiteExplorer, viderCachesExplorer } from './helpers/explorer'
import { BASE_URL, fermerConnexions } from './helpers/session'

// Explorer v1 : limite de 60 requêtes par minute et par adresse IP sur /api/explorer/** (shared/explorer.ts : EXPLORER_LIMITE_PAR_MINUTE).
// Régression : le rendu serveur d'une page appelle l'API en interne (`$fetch` local, sans socket) ; il ne doit JAMAIS compter dans la limite,
// sinon quelques robots suffisent à renvoyer des 429 à tout le monde.
//
// L'adresse du client est lue dans `X-Forwarded-For` UNIQUEMENT quand le socket est local (server/utils/client-ip.ts) : c'est le chemin de
// nginx en production. Chaque test utilise une adresse de documentation (RFC 5737) qui lui est propre.

const LIMITE = 60
const IP_SATUREE = '198.51.100.201'
const IP_VOISINE = '198.51.100.202'
const CHARGEMENTS_PAGE = 70

test.beforeAll(async () => {
  await viderCachesExplorer()
})

test.afterAll(async () => {
  await viderCachesExplorer()
  await fermerConnexions()
})

test.describe('limite par adresse IP de /api/explorer/*', () => {
  test('60 requêtes d’une même adresse passent, la 61e répond 429 avec Retry-After ; une autre adresse n’est pas touchée', async ({ playwright }) => {
    test.setTimeout(180_000)
    const saturee = await playwright.request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { 'x-forwarded-for': IP_SATUREE } })
    const voisine = await playwright.request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: { 'x-forwarded-for': IP_VOISINE } })
    try {
      const statuts: number[] = []
      for (let i = 0; i < LIMITE; i++) statuts.push((await saturee.get('/api/explorer/accueil')).status())
      expect(statuts.filter((s) => s !== 200), 'les 60 premières requêtes doivent passer').toEqual([])

      const refusee = await saturee.get('/api/explorer/accueil')
      expect(refusee.status()).toBe(429)
      const retryAfter = Number(refusee.headers()['retry-after'])
      expect(Number.isInteger(retryAfter)).toBe(true)
      expect(retryAfter).toBeGreaterThan(0)
      expect(retryAfter).toBeLessThanOrEqual(60)
      // La limite est partagée par toutes les routes publiques d'Explorer.
      expect((await saturee.get('/api/explorer/services')).status()).toBe(429)

      expect((await voisine.get('/api/explorer/accueil')).status()).toBe(200)
    } finally {
      await saturee.dispose()
      await voisine.dispose()
    }
  })

  test('70 chargements consécutifs de la page /explorer (rendu serveur) ne produisent aucun 429 et ne consomment aucune limite', async ({ playwright }) => {
    test.setTimeout(300_000)
    await viderCachesExplorer()
    const client = await playwright.request.newContext({ baseURL: BASE_URL })
    try {
      const echecs: string[] = []
      for (let i = 1; i <= CHARGEMENTS_PAGE; i++) {
        const reponse = await client.get('/explorer')
        if (reponse.status() !== 200) echecs.push(`#${i} : ${reponse.status()}`)
      }
      expect(echecs, 'chargements non 200').toEqual([])
      // Le dernier rendu contient bien la page (et non une page d'erreur).
      expect(await (await client.get('/explorer')).text()).toContain('Les bonnes personnes. Pour les bons projets.')
      // Les appels internes du rendu n'ont créé aucun compteur de limite : seules ces requêtes externes sur une PAGE (pas sur l'API) ont eu lieu.
      expect(await clesLimiteExplorer()).toEqual([])
    } finally {
      await client.dispose()
    }
  })
})
