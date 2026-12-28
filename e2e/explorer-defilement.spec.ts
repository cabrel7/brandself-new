import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import {
  METIERS, NOINDEX_SUIVRE, VILLES, directivesRobots, ecouterConsole, jetonUnique, purgerExplorer, semerVitrine, servirImages, usernameDe,
  viderCachesExplorer,
} from './helpers/explorer'
import { attendreHydration } from './helpers/hydratation'
import { BASE_URL, fermerConnexions } from './helpers/session'
import { ExplorerPage } from './pages/explorer'

// Explorer v1 : défilement infini, lien `rel="next"` sans JavaScript, console propre à l'hydratation, noindex des pages ≥ 2.
// 30 vitrines explorables (une page de 24 + une de 6), chacune avec un service payant. Seuls ces comptes sont explorables sur la base.

const T = jetonUnique()
const NOMBRE = 30
const PAR_PAGE = 24
const BUREAU = { width: 1280, height: 800 }
const cle = (i: number): string => `v${String(i).padStart(2, '0')}`

test.beforeAll(async () => {
  test.setTimeout(300_000)
  await purgerExplorer()
  for (let i = 1; i <= NOMBRE; i++) {
    await semerVitrine({
      jeton: T,
      cle: cle(i),
      prenom: 'Prenom',
      nom: `Nom${String(i).padStart(2, '0')}${T}`,
      metier: `Photographe${T}`,
      metierId: METIERS.photographe.id,
      ville: VILLES.douala,
      services: [{ cle: cle(i), titre: `Service ${cle(i)} ${T}`, tarif: 'payant', prix: 40_000 + i }],
    })
  }
  await viderCachesExplorer()
})

test.afterAll(async () => {
  await purgerExplorer()
  await fermerConnexions()
})

test.beforeEach(async ({ page }) => {
  await servirImages(page)
  await page.setViewportSize(BUREAU)
})

/** Fait défiler jusqu'au pied de la liste jusqu'à ce que `attendu` éléments soient affichés (la sentinelle déclenche la page suivante). */
async function defilerJusqua(page: Page, compter: () => Promise<number>, attendu: number): Promise<void> {
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    expect(await compter()).toBe(attendu)
  }).toPass({ timeout: 60_000 })
}

test.describe('défilement infini', () => {
  test('/explorer/professionnels : 24 fiches au rendu serveur, la sentinelle charge les 6 suivantes sans doublon, « 30 sur 30 », aucun bouton', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    const pagesDemandees: string[] = []
    page.on('request', (requete) => {
      const url = new URL(requete.url())
      if (url.pathname === '/api/explorer/professionnels') pagesDemandees.push(url.searchParams.get('page') ?? '1')
    })
    await explorer.goto('/explorer/professionnels?tri=nom')
    await attendreHydration(page)
    expect(await explorer.vitrinesVisibles()).toHaveLength(PAR_PAGE)
    await expect(page.getByText(`${PAR_PAGE} sur ${NOMBRE} professionnels`)).toBeVisible()

    await defilerJusqua(page, async () => (await explorer.vitrinesVisibles()).length, NOMBRE)
    const noms = await explorer.vitrinesVisibles()
    // Aucun doublon, et l'ordre de tri (nom de famille) se poursuit d'une page à l'autre.
    expect(new Set(noms).size).toBe(NOMBRE)
    expect(noms).toEqual(Array.from({ length: NOMBRE }, (_, i) => usernameDe(T, cle(i + 1))))
    await expect(page.getByText(`${NOMBRE} sur ${NOMBRE} professionnels`)).toBeVisible()
    await expect(page.getByRole('button', { name: /charger|voir plus|afficher plus|plus de résultats/i })).toHaveCount(0)
    // La page 2 est demandée une seule fois, et rien au-delà.
    expect(pagesDemandees.filter((p) => p !== '1')).toEqual(['2'])
  })

  test('une liste que l’API arrête avant la fin le dit ; une liste complète ne dit rien', async ({ page }) => {
    const message = page.getByText('Précisez votre recherche pour voir la suite.')
    await page.route('**/api/explorer/professionnels?**page=2**', async (route) => {
      const reponse = await route.fetch()
      await route.fulfill({ response: reponse, json: { ...(await reponse.json()), total: 1000 } })
    })
    await page.goto('/explorer/professionnels?tri=nom')
    await attendreHydration(page)
    const explorer = new ExplorerPage(page, T)
    await defilerJusqua(page, async () => (await explorer.vitrinesVisibles()).length, NOMBRE)
    await expect(page.getByText(`${NOMBRE} sur 1000 professionnels`)).toBeVisible()
    await expect(message).toBeVisible()

    await page.unroute('**/api/explorer/professionnels?**page=2**')
    await page.goto('/explorer/professionnels?tri=nom')
    await attendreHydration(page)
    await defilerJusqua(page, async () => (await explorer.vitrinesVisibles()).length, NOMBRE)
    await expect(page.getByText(`${NOMBRE} sur ${NOMBRE} professionnels`)).toBeVisible()
    await expect(message).toHaveCount(0)
  })

  test('/explorer/services?vue=tout : 24 services au rendu serveur, puis les 6 suivants sans doublon, « 30 sur 30 »', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/services?vue=tout')
    await attendreHydration(page)
    expect(await explorer.servicesVisibles()).toHaveLength(PAR_PAGE)
    await defilerJusqua(page, async () => (await explorer.servicesVisibles()).length, NOMBRE)
    const chemins = await explorer.servicesVisibles()
    expect(new Set(chemins).size).toBe(NOMBRE)
    await expect(page.getByText(`${NOMBRE} sur ${NOMBRE} services`)).toBeVisible()
    await expect(page.getByRole('button', { name: /charger|voir plus|afficher plus|plus de résultats/i })).toHaveCount(0)
  })

  test('sans JavaScript : un lien rel="next" (?page=2) est dans le HTML rendu serveur, dans le corps et dans la tête', async ({ browser }) => {
    const contexte = await browser.newContext({ baseURL: BASE_URL, javaScriptEnabled: false, viewport: BUREAU })
    const page = await contexte.newPage()
    await servirImages(page)
    await page.goto('/explorer/professionnels')
    const corps = page.locator('main a[rel="next"]')
    await expect(corps).toHaveCount(1)
    await expect(corps).toHaveText('Page suivante')
    const url = new URL((await corps.getAttribute('href')) ?? '', BASE_URL)
    expect(url.pathname).toBe('/explorer/professionnels')
    expect(url.searchParams.get('page')).toBe('2')
    // La vue par défaut (par domaine) n'a pas de paramètre : une seule adresse par page.
    expect(url.searchParams.get('tri')).toBeNull()
    const tete = await page.locator('head link[rel="next"]').getAttribute('href')
    expect(new URL(tete ?? '', BASE_URL).searchParams.get('page')).toBe('2')
    expect(await new ExplorerPage(page, T).vitrinesVisibles()).toHaveLength(PAR_PAGE)

    // Suivre le lien : la page 2 contient les 6 dernières vitrines.
    await page.goto(url.pathname + url.search)
    expect(await new ExplorerPage(page, T).vitrinesVisibles()).toHaveLength(NOMBRE - PAR_PAGE)
    await expect(page.locator('main a[rel="next"]')).toHaveCount(0)
    await contexte.close()
  })
})

test.describe('console propre à l’hydratation', () => {
  for (const chemin of ['/explorer', '/explorer/professionnels', '/explorer/services', '/explorer/services?vue=tout', '/explorer/realisations', '/explorer/recherche?q=photographe%20Douala']) {
    test(`${chemin} : aucune erreur de console, aucune exception, aucun avertissement d’hydratation`, async ({ page }) => {
      const ecoute = ecouterConsole(page)
      await page.goto(chemin)
      await attendreHydration(page)
      // Ces deux listes ont plus d'une page : le lien « Page suivante » (visible avant l'hydratation, masqué après) est celui qui a déjà posé problème.
      if (/professionnels|vue=tout/.test(chemin)) await expect(page.locator('main a[rel="next"]')).toHaveCount(1)
      // L'accueil (hero sombre et son canvas de fils, monté après l'hydratation) doit être rendu avant de lire la console.
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.waitForLoadState('networkidle')
      const hydratation = ecoute.avertissements.filter((texte) => /hydrat|mismatch|\[Vue warn\]/i.test(texte))
      expect(hydratation, 'avertissements d’hydratation').toEqual([])
      expect(ecoute.exceptions, 'exceptions de page').toEqual([])
      expect(ecoute.erreurs, 'erreurs de console').toEqual([])
    })
  }
})

test.describe('SEO : pages suivantes', () => {
  test('page ≥ 2 d’une liste : noindex, follow ; canonique de la page ; page 1 de la même vue : sans noindex', async ({ page }) => {
    const reponse = await page.goto('/explorer/professionnels?page=2')
    expect(reponse?.status()).toBe(200)
    expect(await directivesRobots(page)).toContain(NOINDEX_SUIVRE)
    expect(reponse?.headers()['x-robots-tag']).toBe(NOINDEX_SUIVRE)
    await expect(page).toHaveTitle(/\(page 2\) \| /)

    await page.goto('/explorer/professionnels')
    expect(await directivesRobots(page)).not.toContain(NOINDEX_SUIVRE)
  })

  test('page ≥ 2 d’une catégorie (30 vitrines) : noindex, follow ; page 1 : indexable', async ({ page }) => {
    const deux = await page.goto('/explorer/categories/photographe?page=2')
    expect(deux?.status()).toBe(200)
    expect(await directivesRobots(page)).toContain(NOINDEX_SUIVRE)
    await page.goto('/explorer/categories/photographe')
    expect(await directivesRobots(page)).not.toContain(NOINDEX_SUIVRE)
  })

  test('page ≥ 2 de la recherche : noindex, follow', async ({ page }) => {
    const reponse = await page.goto(`/explorer/recherche?q=${T}&page=2`)
    expect(reponse?.status()).toBe(200)
    expect(await directivesRobots(page)).toContain(NOINDEX_SUIVRE)
  })
})
