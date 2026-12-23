import { expect, test } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'
import {
  METIERS, NOINDEX_SUIVRE, VILLES, canoniqueChemin, directivesRobots, espacesNormaux, jetonUnique, purgerExplorer, semerVitrine,
  servirImages, usernameDe, viderCachesExplorer,
} from './helpers/explorer'
import { attendreHydration } from './helpers/hydratation'
import { ouvrirContexte } from './helpers/ia'
import { BASE_URL, fermerConnexions, seConnecter } from './helpers/session'
import type { Session } from './helpers/session'
import { ExplorerPage } from './pages/explorer'

// Explorer v1 : parcours réels des pages publiques sur une vraie base. Données semées en base (jeton unique par exécution, purge avant
// et après) : 6 vitrines explorables + 3 qui ne le sont pas. Le catalogue (métiers, villes, pays) vient de la migration 0039.
//
//   photographe / Douala   : p1 (24 999 XAF, métier « Photographe »), p2 (25 000, « photographe »), p3 (100 000, « Photographé ») : 3 vitrines
//   avocat / Yaoundé       : q1 (100 001 XAF), q2 (gratuit)                                                                        : 2 vitrines
//   développeur / Bafoussam: r1 (sur devis)                                                                                        : 1 vitrine
//   NON explorables        : n1 exclue, n2 sans service, n3 non publiée (photographe / Douala)
//
// Le drapeau EXPLORER_PUBLIC (404) n'est PAS testé ici : il est figé au build (shared/env.ts) et le serveur e2e ne le rend pas configurable.

const T = jetonUnique()
const BUREAU = { width: 1280, height: 800 }
const CLES_EXPLORABLES = ['p1', 'p2', 'p3', 'q1', 'q2', 'r1'] as const
const CLES_CACHEES = ['n1', 'n2', 'n3'] as const
const unique = (cle: string): string => usernameDe(T, cle)
const titreService = (cle: string): string => `Service ${cle} ${T}`

let session: Session

test.beforeAll(async ({ playwright }) => {
  test.setTimeout(240_000)
  await purgerExplorer()
  const photographe = { metierId: METIERS.photographe.id, ville: VILLES.douala }
  const ligne = { jeton: T }
  await semerVitrine({ ...ligne, ...photographe, cle: 'p1', prenom: 'Zoe', nom: `Abanda${T}`, metier: `Photographe${T}`, services: [{ cle: 'p1', titre: titreService('p1'), tarif: 'payant', prix: 24_999 }] })
  await semerVitrine({ ...ligne, ...photographe, cle: 'p2', prenom: 'Marc', nom: `Mbarga${T}`, metier: `photographe${T}`, services: [{ cle: 'p2', titre: titreService('p2'), tarif: 'payant', prix: 25_000 }] })
  await semerVitrine({ ...ligne, ...photographe, cle: 'p3', prenom: 'Alice', nom: `Zogo${T}`, metier: `Photographé${T}`, services: [{ cle: 'p3', titre: titreService('p3'), tarif: 'payant', prix: 100_000 }] })
  const avocat = { metierId: METIERS.avocat.id, ville: VILLES.yaounde }
  await semerVitrine({ ...ligne, ...avocat, cle: 'q1', prenom: 'Paul', nom: `Eyenga${T}`, metier: `Avocat${T}`, services: [{ cle: 'q1', titre: titreService('q1'), tarif: 'payant', prix: 100_001 }] })
  await semerVitrine({ ...ligne, ...avocat, cle: 'q2', prenom: 'Rose', nom: `Nkolo${T}`, metier: `Avocat${T}`, services: [{ cle: 'q2', titre: titreService('q2'), tarif: 'gratuit' }] })
  await semerVitrine({ ...ligne, metierId: METIERS.developpeurWeb.id, ville: VILLES.bafoussam, cle: 'r1', prenom: 'Luc', nom: `Tchoua${T}`, metier: `Developpeur${T}`, services: [{ cle: 'r1', titre: titreService('r1'), tarif: 'devis' }] })
  await semerVitrine({ ...ligne, ...photographe, cle: 'n1', prenom: 'Exclu', nom: `Cache1${T}`, metier: `Photographe${T}`, exclue: true, services: [{ cle: 'n1', titre: titreService('n1'), tarif: 'gratuit' }] })
  await semerVitrine({ ...ligne, ...photographe, cle: 'n2', prenom: 'Sans', nom: `Cache2${T}`, metier: `Photographe${T}`, services: [] })
  await semerVitrine({ ...ligne, ...photographe, cle: 'n3', prenom: 'Brouillon', nom: `Cache3${T}`, metier: `Photographe${T}`, publiee: false, services: [{ cle: 'n3', titre: titreService('n3'), tarif: 'gratuit' }] })
  await viderCachesExplorer()
  session = await seConnecter(playwright)
})

test.afterAll(async () => {
  await session?.api.dispose()
  await purgerExplorer()
  await fermerConnexions()
})

test.beforeEach(async ({ page }) => {
  await servirImages(page)
})

async function pageSansJavaScript(browser: Browser) {
  const contexte = await browser.newContext({ baseURL: BASE_URL, javaScriptEnabled: false, viewport: BUREAU })
  const page = await contexte.newPage()
  await servirImages(page)
  return { contexte, page }
}

test.describe('rendu serveur de /explorer (sans JavaScript)', () => {
  test('répond 200 avec un seul h1, un titre, une canonique et la liste des domaines qui ont des vitrines', async ({ browser }) => {
    const { contexte, page } = await pageSansJavaScript(browser)
    const reponse = await page.goto('/explorer')
    expect(reponse?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Les bonnes personnes. Pour les bons projets.')
    await expect(page).toHaveTitle(/^Explorer : trouvez le bon professionnel \| /)
    expect(await canoniqueChemin(page)).toBe('/explorer')
    // « Tous les domaines » (#domaines) ne liste que les domaines qui ont des vitrines visibles : photographe, avocat et développeur web
    // sont semés, donc au moins 3 domaines, chacun mène à sa page catégorie (liens simples, présents sans JavaScript).
    const domaines = page.locator('#domaines li a')
    expect(await domaines.count()).toBeGreaterThanOrEqual(3)
    for (const lien of await domaines.all()) {
      await expect(lien).toHaveAttribute('href', /^\/explorer\/categories\/[a-z0-9-]+$/)
    }
    await contexte.close()
  })

  test('le formulaire de recherche GET fonctionne sans JavaScript et mène à /explorer/recherche?q=…', async ({ browser }) => {
    const { contexte, page } = await pageSansJavaScript(browser)
    await page.goto('/explorer')
    await page.getByRole('searchbox', { name: 'Décrivez ce dont vous avez besoin' }).fill('photographe')
    await page.getByRole('search').getByRole('button', { name: /Explorer/ }).click()
    await expect(page).toHaveURL(/\/explorer\/recherche\?/)
    expect(new URL(page.url()).searchParams.get('q')).toBe('photographe')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Résultats pour « photographe »')
    await contexte.close()
  })

  test('le HTML rendu serveur ne mentionne jamais « Studio » (l’état connecté ne se lit qu’après hydratation)', async ({ browser }) => {
    const { contexte, page } = await pageSansJavaScript(browser)
    await page.goto('/explorer')
    // Sans JavaScript, `page.content()` est exactement le HTML renvoyé par le serveur.
    const html = await page.content()
    expect(html).not.toMatch(/>\s*Studio\s*</)
    await expect(page.getByRole('banner').getByRole('link', { name: 'Studio' })).toHaveCount(0)
    await expect(page.getByRole('banner').getByRole('link', { name: 'Se connecter' })).toBeVisible()
    await contexte.close()
  })

  test('rendu serveur brut de /explorer : un seul h1, hero lisible sans canvas, recherche GET fonctionnelle, aucun « Studio »', async ({ browser, request }) => {
    // HTML exact renvoyé par le serveur (aucun script exécuté) : le canvas de fils du hero n'y existe pas, le texte du hero si.
    const html = await (await request.get('/explorer')).text()
    expect(html).not.toMatch(/>\s*Studio\s*</)
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1)
    expect(html).not.toContain('<canvas')

    const { contexte, page } = await pageSansJavaScript(browser)
    await page.goto('/explorer')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    const hero = page.getByRole('region', { name: 'Les bonnes personnes. Pour les bons projets.' })
    await expect(hero.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(hero.getByText('Le hub des professionnels')).toBeVisible()
    await expect(hero.getByText(/Explorez les vitrines de professionnels/)).toBeVisible()
    await expect(page.locator('main canvas')).toHaveCount(0)
    // Recherches fréquentes : de simples liens GET vers la recherche.
    await expect(hero.getByRole('link', { name: 'photographe à Douala' })).toHaveAttribute('href', /^\/explorer\/recherche\?q=photographe&ville=douala$/)

    // La recherche du hero (formulaire GET natif) : la requête voyage dans l'adresse.
    const recherche = hero.getByRole('search')
    await expect(recherche).toHaveAttribute('method', 'get')
    await recherche.getByRole('searchbox', { name: 'Décrivez ce dont vous avez besoin' }).fill(`Photographe${T}`)
    await recherche.getByRole('button', { name: /Explorer/ }).click()
    await expect(page).toHaveURL(/\/explorer\/recherche\?/)
    expect(new URL(page.url()).searchParams.get('q')).toBe(`Photographe${T}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Résultats pour « Photographe${T} »`)
    await contexte.close()
  })
})

test.describe('visiteur et utilisateur connecté', () => {
  test('un visiteur voit « Se connecter » et « Créer ma vitrine », pas « Studio »', async ({ page }) => {
    await page.setViewportSize(BUREAU)
    await page.goto('/explorer')
    await attendreHydration(page)
    const entete = page.getByRole('banner')
    await expect(entete.getByRole('link', { name: 'Se connecter' })).toBeVisible()
    await expect(entete.getByRole('link', { name: 'Créer ma vitrine' })).toBeVisible()
    await expect(entete.getByRole('link', { name: 'Studio' })).toHaveCount(0)
  })

  test('après connexion, l’en-tête montre « Studio » et plus « Se connecter »', async ({ browser }) => {
    const contexte = await ouvrirContexte(browser, session, { viewport: BUREAU })
    const page = await contexte.newPage()
    await page.goto('/explorer')
    const entete = page.getByRole('banner')
    // L'état connecté se lit après l'hydratation : on attend « Studio » avant de contrôler l'absence de « Se connecter ».
    await expect(entete.getByRole('link', { name: 'Studio', exact: true })).toBeVisible({ timeout: 60_000 })
    await expect(entete.getByRole('link', { name: 'Studio', exact: true })).toHaveAttribute('href', '/studio')
    await expect(entete.getByRole('link', { name: 'Se connecter' })).toHaveCount(0)
    await expect(entete.getByRole('link', { name: 'Créer ma vitrine' })).toHaveCount(0)
    await contexte.close()
  })
})

test.describe('vitrines explorables et non explorables', () => {
  const attendues = CLES_EXPLORABLES.map(unique)
  const cachees = CLES_CACHEES.map(unique)

  // L'accueil ne dresse pas la liste des professionnels (c'est le rôle de /explorer/professionnels) : il ne lie que les vitrines de ses
  // services (« Pour quel budget ? ») et de ses réalisations. On vérifie donc que tout lien vers une vitrine est un vrai <a href="/username">
  // d'une vitrine explorable, qu'il y en a au moins un, et qu'aucune des 3 autres n'apparaît.
  test('l’accueil ne lie que des vitrines explorables par de vrais liens <a href="/username">, jamais l’une des 3 autres', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer')
    const visibles = await explorer.vitrinesVisibles()
    expect(visibles.length).toBeGreaterThan(0)
    for (const nom of visibles) expect(attendues, `${nom} ne doit pas apparaître : vitrine non explorable`).toContain(nom)
    for (const nom of cachees) await expect(page.locator(`a[href="/${nom}"]`)).toHaveCount(0)
  })

  test('la recherche trouve les 6 vitrines explorables et aucune des 3 autres', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto(`/explorer/recherche?q=${T}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Résultats pour « ${T} »`)
    expect([...(await explorer.vitrinesVisibles())].sort()).toEqual([...attendues].sort())
  })

  test('/explorer/professionnels liste les 6 vitrines explorables, aucune des 3 autres', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels')
    expect([...(await explorer.vitrinesVisibles())].sort()).toEqual([...attendues].sort())
  })

  test('/explorer/professionnels rend des fiches portrait (article), chacune avec un lien vers sa vitrine, et aucune fiche des 3 autres', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels')
    await expect(explorer.fichesProfessionnels()).toHaveCount(CLES_EXPLORABLES.length)
    for (const cle of CLES_EXPLORABLES) {
      const fiche = explorer.ficheDe(unique(cle))
      await expect(fiche, `fiche de ${cle}`).toHaveCount(1)
      await expect(fiche.getByRole('heading', { level: 3 })).toContainText(T)
      await expect(fiche.getByRole('link', { name: /Voir la vitrine/ })).toHaveAttribute('href', `/${unique(cle)}`)
      // Services en `ul > li` dans la fiche : le service semé de la vitrine et son prix.
      await expect(fiche.getByRole('list', { name: 'Services' }).getByRole('listitem')).toContainText([titreService(cle)])
    }
    for (const cle of CLES_CACHEES) await expect(explorer.ficheDe(unique(cle))).toHaveCount(0)
  })

  test('/explorer/services liste les services des 6 vitrines explorables, aucun de ceux des 3 autres', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/services')
    const attenduesServices = CLES_EXPLORABLES.map((cle) => `/${unique(cle)}/services/svc-${cle}`)
    expect([...(await explorer.servicesVisibles())].sort()).toEqual([...attenduesServices].sort())
    for (const cle of CLES_CACHEES) await expect(page.getByText(titreService(cle))).toHaveCount(0)
  })

  test('la catégorie « photographe » et le lieu « Douala » ne montrent que les 3 vitrines photographes explorables', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    const trois = ['p1', 'p2', 'p3'].map(unique).sort()
    await explorer.goto('/explorer/categories/photographe')
    expect([...(await explorer.vitrinesVisibles())].sort()).toEqual(trois)
    await explorer.goto('/explorer/lieux/cm/douala')
    expect([...(await explorer.vitrinesVisibles())].sort()).toEqual(trois)
  })

  test('le sitemap d’Explorer ne contient aucune vitrine non explorable, et référence les pages au-dessus du seuil', async ({ request }) => {
    const reponse = await request.get('/api/__sitemap__/explorer')
    expect(reponse.status()).toBe(200)
    const { urls } = (await reponse.json()) as { urls: Array<{ loc: string, lastmod: string }> }
    const chemins = urls.map((u) => new URL(u.loc, BASE_URL).pathname)
    for (const nom of [...cachees, ...attendues]) expect(chemins.some((c) => c.includes(nom)), nom).toBe(false)
    // 6 vitrines au total (>= 3) : annuaire, services, accueil, catégorie « photographe » (3), pays CM (6), ville de Douala (3).
    expect(chemins).toEqual(expect.arrayContaining([
      '/explorer', '/explorer/professionnels', '/explorer/services', '/explorer/categories/photographe', '/explorer/lieux/cm', '/explorer/lieux/cm/douala',
    ]))
    // Sous le seuil de 3 : avocat (2 vitrines), Yaoundé (2), développeur web (1), Bafoussam (1).
    for (const absent of ['/explorer/categories/avocat', '/explorer/lieux/cm/yaounde', '/explorer/categories/developpeur-web', '/explorer/lieux/cm/bafoussam']) {
      expect(chemins, absent).not.toContain(absent)
    }
    for (const u of urls) expect(Number.isNaN(Date.parse(u.lastmod)), `lastmod de ${u.loc}`).toBe(false)
  })
})

test.describe('/explorer/professionnels : trois vues groupées', () => {
  test('par métier : un groupe titré par métier, deux écritures d’un même métier (casse, accent) forment UN groupe', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels?tri=metier')
    // Groupes triés par métier normalisé : avocat (q1, q2), développeur (r1), photographe (p1, p2, p3 écrits de trois façons).
    expect(await explorer.titresGroupes()).toEqual([`Avocat${T}`, `Developpeur${T}`, `Photographe${T}`])
    const sections = page.locator('main section[aria-labelledby^="groupe-"]')
    await expect(sections).toHaveCount(3)
    await expect(sections.nth(0).getByRole('link')).toHaveCount(2)
    await expect(sections.nth(1).getByRole('link')).toHaveCount(1)
    // Les trois écritures « Photographe », « photographe » et « Photographé » sont dans le MÊME groupe, dans l'ordre du nom de famille.
    const hrefs = await sections.nth(2).getByRole('link').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href')))
    expect(hrefs).toEqual(['p1', 'p2', 'p3'].map((cle) => `/${unique(cle)}`))
  })

  test('par ville : un groupe titré par ville (Bafoussam, Douala, Yaoundé), avec le bon nombre de vitrines', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels?tri=ville')
    expect(await explorer.titresGroupes()).toEqual(['Bafoussam', 'Douala', 'Yaoundé'])
    const sections = page.locator('main section[aria-labelledby^="groupe-"]')
    await expect(sections.nth(0).getByRole('link')).toHaveCount(1)
    await expect(sections.nth(1).getByRole('link')).toHaveCount(3)
    await expect(sections.nth(2).getByRole('link')).toHaveCount(2)
  })

  test('de A à Z : groupes par lettre du NOM DE FAMILLE (et non du prénom), vitrines dans l’ordre du nom', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels?tri=nom')
    // Noms : Abanda (prénom Zoe), Eyenga, Mbarga, Nkolo, Tchoua, Zogo (prénom Alice) : l'ordre suit le nom, pas le prénom.
    expect(await explorer.titresGroupes()).toEqual(['A', 'E', 'M', 'N', 'T', 'Z'])
    expect(await explorer.vitrinesVisibles()).toEqual(['p1', 'q1', 'p2', 'q2', 'r1', 'p3'].map(unique))
    // La vue active est signalée.
    await expect(page.getByRole('navigation', { name: 'Choisir une vue' }).getByRole('link', { name: 'De A à Z' })).toHaveAttribute('aria-current', 'true')
  })
})

test.describe('/explorer/services : tranches de budget (XAF)', () => {
  const tranche = async (page: Page, cle: string): Promise<string[]> => {
    await new ExplorerPage(page, T).goto(`/explorer/services?tranche=${cle}`)
    return (await new ExplorerPage(page, T).servicesVisibles()).map((chemin) => chemin.split('/svc-')[1] ?? '')
  }

  test('moins de 25 000 : 24 999 y est, 25 000 n’y est pas', async ({ page }) => {
    expect(await tranche(page, 'moins-25000')).toEqual(['p1'])
  })

  test('de 25 000 à 100 000 : 25 000 et 100 000 y sont, 24 999 et 100 001 n’y sont pas', async ({ page }) => {
    expect((await tranche(page, '25000-100000')).sort()).toEqual(['p2', 'p3'])
  })

  test('plus de 100 000 : 100 001 y est, 100 000 n’y est pas ; gratuit et sur devis sont dans aucune tranche', async ({ page }) => {
    expect(await tranche(page, 'plus-100000')).toEqual(['q1'])
  })

  test('sans tranche : prix formatés, « Gratuit » et « Sur devis » regroupés hors tranches, compteurs des tranches', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/services')
    const prix = async (cle: string): Promise<string> => espacesNormaux(await explorer.ligneService(titreService(cle)).innerText())
    expect(await prix('p1')).toContain('24 999 XAF')
    expect(await prix('p2')).toContain('25 000 XAF')
    expect(await prix('p3')).toContain('100 000 XAF')
    expect(await prix('q1')).toContain('100 001 XAF')
    expect(await prix('q2')).toContain('Gratuit')
    expect(await prix('q2')).not.toContain('XAF')
    expect(await prix('r1')).toContain('Sur devis')
    expect(await prix('r1')).not.toContain('XAF')
    expect(await explorer.titresGroupes()).toEqual(['Moins de 25 000', '25 000 à 100 000', 'Plus de 100 000', 'Gratuit ou sur devis'])
    const budget = page.getByRole('navigation', { name: 'Votre budget' })
    await expect(budget.getByRole('link', { name: /Moins de 25 000/ })).toContainText('1 service')
    await expect(budget.getByRole('link', { name: /25 000 à 100 000/ })).toContainText('2 services')
    await expect(budget.getByRole('link', { name: /Plus de 100 000/ })).toContainText('1 service')
  })
})

test.describe('SEO des pages d’Explorer', () => {
  // Pas de seuil dans l'interface : une page « indexable » ne porte PAS la directive `noindex, follow` d'Explorer. (En développement le
  // site peut ajouter sa propre directive hors production : seule la production, e2e/seo, peut prouver l'absence totale de noindex.)
  async function robots(page: Page, chemin: string): Promise<{ meta: string[], entete: string | undefined, canonique: string }> {
    const reponse = await page.goto(chemin)
    return { meta: await directivesRobots(page), entete: reponse?.headers()['x-robots-tag'], canonique: await canoniqueChemin(page) }
  }

  test('catégorie avec 3 vitrines : indexable, canonique propre', async ({ page }) => {
    const seo = await robots(page, '/explorer/categories/photographe')
    expect(seo.meta).not.toContain(NOINDEX_SUIVRE)
    expect(seo.entete).not.toBe(NOINDEX_SUIVRE)
    expect(seo.canonique).toBe('/explorer/categories/photographe')
  })

  test('catégorie avec 2 vitrines : noindex, follow (balise et en-tête)', async ({ page }) => {
    const seo = await robots(page, '/explorer/categories/avocat')
    expect(seo.meta).toContain(NOINDEX_SUIVRE)
    expect(seo.entete).toBe(NOINDEX_SUIVRE)
    expect(seo.canonique).toBe('/explorer/categories/avocat')
  })

  test('lieu : Douala (3) indexable, pays CM (6) indexable, Yaoundé (2) noindex', async ({ page }) => {
    expect((await robots(page, '/explorer/lieux/cm/douala')).meta).not.toContain(NOINDEX_SUIVRE)
    expect((await robots(page, '/explorer/lieux/cm')).meta).not.toContain(NOINDEX_SUIVRE)
    const yaounde = await robots(page, '/explorer/lieux/cm/yaounde')
    expect(yaounde.meta).toContain(NOINDEX_SUIVRE)
    expect(yaounde.canonique).toBe('/explorer/lieux/cm/yaounde')
  })

  test('annuaire et services (6 ≥ seuil) indexables dans leur vue par défaut ; une autre vue ou une tranche : noindex', async ({ page }) => {
    expect((await robots(page, '/explorer/professionnels')).meta).not.toContain(NOINDEX_SUIVRE)
    expect((await robots(page, '/explorer/services')).meta).not.toContain(NOINDEX_SUIVRE)
    expect((await robots(page, '/explorer/professionnels?tri=ville')).meta).toContain(NOINDEX_SUIVRE)
    expect((await robots(page, '/explorer/services?tranche=moins-25000')).meta).toContain(NOINDEX_SUIVRE)
  })

  test('une recherche est toujours noindex, follow', async ({ page }) => {
    const seo = await robots(page, `/explorer/recherche?q=${T}`)
    expect(seo.meta).toContain(NOINDEX_SUIVRE)
    expect(seo.entete).toBe(NOINDEX_SUIVRE)
  })
})
