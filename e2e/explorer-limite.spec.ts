import { expect, test } from '@playwright/test'
import { clesLimiteExplorer, viderCachesExplorer } from './helpers/explorer'
import { BASE_URL, fermerConnexions } from './helpers/session'

// Explorer v1 : limite de 60 requêtes par minute et par adresse IP sur /api/explorer/** (shared/explorer.ts : EXPLORER_LIMITE_PAR_MINUTE).
// Régression : le rendu serveur d'une page appelle l'API en interne (`$fetch` local, sans socket) ; il ne doit JAMAIS compter dans la limite,
// sinon quelques robots suffisent à renvoyer des 429 à tout le monde.
//
// Le refus (429 à la 61e requête d'une même adresse) n'est PAS testé ici : le serveur e2e est `pnpm dev`, dont les requêtes arrivent sans
// adresse de socket (traitées comme internes, donc jamais limitées). Ce refus est couvert par les tests d'intégration
// (tests/integration/explorer-api-recherche.test.ts et explorer-api-catalogue.test.ts) et se vérifie sur le serveur réel par 80 requêtes
// rapides sur /api/explorer/accueil (60 en 200, puis 429 avec Retry-After) ; aucun script de déploiement ne le contrôle.

const CHARGEMENTS_PAGE = 70

test.beforeAll(async () => {
  await viderCachesExplorer()
})

test.afterAll(async () => {
  await viderCachesExplorer()
  await fermerConnexions()
})

test.describe('rendu serveur et limite par adresse IP de /api/explorer/*', () => {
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
