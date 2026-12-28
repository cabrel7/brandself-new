import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'
import {
  METIERS, NOINDEX_SUIVRE, VILLES, canoniqueChemin, directivesRobots, espacesNormaux, jetonUnique, purgerExplorer, semerVitrine,
  servirImages, usernameDe, viderCachesExplorer,
} from './helpers/explorer'
import { attendreHydration } from './helpers/hydratation'
import { ouvrirContexte } from './helpers/ia'
import { BASE_URL, db, fermerConnexions, seConnecter } from './helpers/session'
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
  test('répond 200 avec un seul h1, un titre, une canonique et la liste de tous les domaines, sans « 0 vitrine »', async ({ browser }) => {
    const { contexte, page } = await pageSansJavaScript(browser)
    const reponse = await page.goto('/explorer')
    expect(reponse?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Les bonnes personnes. Pour les bons projets.')
    await expect(page).toHaveTitle(/^Explorer : trouvez le bon professionnel \| /)
    expect(await canoniqueChemin(page)).toBe('/explorer')
    // « Tous les domaines » (#domaines) liste TOUS les domaines ouverts (la taxonomie en compte 13), y compris ceux qui n'ont aucune vitrine :
    // chacun mène à sa page catégorie (liens simples, présents sans JavaScript), et seuls les 3 domaines semés portent un compteur.
    const domaines = page.locator('#domaines li a')
    expect(await domaines.count()).toBeGreaterThanOrEqual(13)
    await expect(domaines.filter({ hasText: /\d+ vitrines?/ })).toHaveCount(3)
    expect(await page.locator('main').innerText()).not.toMatch(/(^|\D)0 vitrine/)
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
    await expect(page.getByRole('banner').getByRole('link', { name: 'Connexion' })).toBeVisible()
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
    // Tirées des vitrines présentes (métier, ville) : aucune ne mène à une recherche sans résultat.
    const frequentes = await hero.locator('p', { hasText: 'Souvent cherché' }).getByRole('link').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href') ?? ''))
    expect(frequentes.length).toBeGreaterThan(0)
    for (const href of frequentes) {
      expect(href).toMatch(/^\/explorer\/recherche\?q=[^&]+(&pays=[a-z]{2}&ville=[a-z0-9-]+)?$/)
      const resultats = await request.get(href)
      expect(resultats.status(), href).toBe(200)
      expect(await resultats.text(), href).not.toContain('Aucun professionnel trouvé')
    }
    // Des visages réels sous le champ : chaque portrait mène à une vitrine explorable.
    const visages = await hero.getByRole('list', { name: 'Des professionnels à découvrir' }).getByRole('link').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href') ?? ''))
    expect(visages).toHaveLength(5)
    for (const href of visages) expect(CLES_EXPLORABLES.map((cle) => `/${unique(cle)}`)).toContain(href)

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

test.describe('page « Domaines »', () => {
  test('/explorer/categories liste tous les domaines sans JavaScript, chacun vers sa page, avec un seul h1 et une canonique propre', async ({ browser }) => {
    const { contexte, page } = await pageSansJavaScript(browser)
    const reponse = await page.goto('/explorer/categories')
    expect(reponse?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tous les domaines')
    expect(await canoniqueChemin(page)).toBe('/explorer/categories')
    const liens = page.getByRole('main').getByRole('heading', { level: 2 }).getByRole('link')
    expect(await liens.count()).toBeGreaterThanOrEqual(13)
    for (const lien of await liens.all()) await expect(lien).toHaveAttribute('href', /^\/explorer\/categories\/[a-z0-9-]+$/)
    // Trois domaines semés : eux seuls ont un nombre.
    await expect(page.getByRole('main').getByText(/^\d+ vitrines?$/)).toHaveCount(3)
    expect(await page.locator('main').innerText()).not.toMatch(/(^|\D)0 vitrine/)
    // Atteignable depuis la barre du haut (active) et le pied de page.
    await expect(page.getByRole('navigation', { name: 'Navigation d’Explorer', exact: true }).getByRole('link', { name: 'Domaines' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Domaines' })).toHaveAttribute('href', '/explorer/categories')
    await contexte.close()
  })
})

test.describe('visiteur et utilisateur connecté', () => {
  test('un visiteur voit « Connexion » et « Créer ma vitrine », pas « Studio »', async ({ page }) => {
    await page.setViewportSize(BUREAU)
    await page.goto('/explorer')
    await attendreHydration(page)
    const entete = page.getByRole('banner')
    await expect(entete.getByRole('link', { name: 'Connexion' })).toBeVisible()
    await expect(entete.getByRole('link', { name: 'Créer ma vitrine' })).toBeVisible()
    await expect(entete.getByRole('link', { name: 'Studio' })).toHaveCount(0)
  })

  test('après connexion, l’en-tête montre « Studio » et plus « Connexion »', async ({ browser }) => {
    const contexte = await ouvrirContexte(browser, session, { viewport: BUREAU })
    const page = await contexte.newPage()
    await page.goto('/explorer')
    const entete = page.getByRole('banner')
    // L'état connecté se lit après l'hydratation : on attend « Studio » avant de contrôler l'absence de « Connexion ».
    await expect(entete.getByRole('link', { name: 'Studio', exact: true })).toBeVisible({ timeout: 60_000 })
    await expect(entete.getByRole('link', { name: 'Studio', exact: true })).toHaveAttribute('href', '/studio')
    await expect(entete.getByRole('link', { name: 'Connexion' })).toHaveCount(0)
    await expect(entete.getByRole('link', { name: 'Créer ma vitrine' })).toHaveCount(0)
    await contexte.close()
  })
})

test.describe('vitrines explorables et non explorables', () => {
  const attendues = CLES_EXPLORABLES.map(unique)
  const cachees = CLES_CACHEES.map(unique)

  // L'accueil ne dresse pas la liste des professionnels (c'est le rôle de /explorer/professionnels) : il lie les vitrines par leurs services
  // (carrousel), leurs réalisations et « À la une ». On vérifie donc que tout lien vers une vitrine (quelle que soit la profondeur du chemin)
  // mène à une vitrine explorable, qu'il y en a au moins un, et qu'aucune des 3 autres n'apparaît.
  test('l’accueil ne lie que des vitrines explorables, jamais l’une des 3 autres', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer')
    const liees = await explorer.vitrinesLiees()
    expect(liees.length).toBeGreaterThan(0)
    for (const nom of liees) expect(attendues, `${nom} ne doit pas apparaître : vitrine non explorable`).toContain(nom)
    for (const nom of cachees) await expect(page.locator(`a[href^="/${nom}"]`)).toHaveCount(0)
  })

  test('l’accueil ne montre pas deux fois la même personne au même endroit : visages et services sont distincts', async ({ page }) => {
    await page.goto('/explorer')
    for (const zone of [page.getByRole('list', { name: 'Des professionnels à découvrir' }), page.getByRole('region', { name: 'Services, défilement horizontal' })]) {
      const hrefs = await zone.getByRole('link').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href') ?? ''))
      expect(hrefs.length).toBeGreaterThan(0)
      expect(new Set(hrefs).size).toBe(hrefs.length)
    }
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
    const attenduesServices = CLES_EXPLORABLES.map((cle) => `/${unique(cle)}/services/svc-${cle}`)
    // Vue d'ensemble et planche entière : chaque service une seule fois.
    for (const chemin of ['/explorer/services', '/explorer/services?vue=tout']) {
      await explorer.goto(chemin)
      expect([...(await explorer.servicesVisibles())].sort(), chemin).toEqual([...attenduesServices].sort())
      for (const cle of CLES_CACHEES) await expect(page.getByText(titreService(cle))).toHaveCount(0)
    }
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
    // 6 vitrines au total (>= 3) : annuaire, services, domaines, accueil, catégorie « photographe » (3), pays CM (6), ville de Douala (3).
    expect(chemins).toEqual(expect.arrayContaining([
      '/explorer', '/explorer/professionnels', '/explorer/services', '/explorer/categories', '/explorer/categories/photographe', '/explorer/lieux/cm', '/explorer/lieux/cm/douala',
    ]))
    // Sous le seuil de 3 : réalisations (aucune), avocat (2 vitrines), Yaoundé (2), développeur web (1), Bafoussam (1).
    for (const absent of ['/explorer/realisations', '/explorer/categories/avocat', '/explorer/lieux/cm/yaounde', '/explorer/categories/developpeur-web', '/explorer/lieux/cm/bafoussam']) {
      expect(chemins, absent).not.toContain(absent)
    }
    for (const u of urls) expect(Number.isNaN(Date.parse(u.lastmod)), `lastmod de ${u.loc}`).toBe(false)
  })
})

test.describe('/explorer/professionnels : trois vues groupées', () => {
  test('par domaine (vue par défaut) : un groupe titré par domaine, dans l’ordre de la taxonomie, avec un sommaire', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels')
    // Droit (q1, q2), numérique (r1), photo (p1, p2, p3, dont le métier est écrit de trois façons).
    expect(await explorer.titresGroupes()).toEqual(['Droit et justice', 'Technologie et numérique', 'Photo, vidéo et événementiel'])
    const sommaire = page.getByRole('navigation', { name: 'Aller à un domaine' }).getByRole('link')
    expect(await sommaire.evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href')))).toEqual(['#groupe-droit-justice', '#groupe-technologie-numerique', '#groupe-photo-video-evenementiel'])
    const sections = page.locator('main section[aria-labelledby^="groupe-"]')
    await expect(sections).toHaveCount(3)
    await expect(sections.nth(0).getByRole('link')).toHaveCount(2)
    await expect(sections.nth(1).getByRole('link')).toHaveCount(1)
    // Les trois écritures « Photographe », « photographe » et « Photographé » sont dans le MÊME groupe, dans l'ordre du nom de famille.
    const hrefs = await sections.nth(2).getByRole('link').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href')))
    expect(hrefs).toEqual(['p1', 'p2', 'p3'].map((cle) => `/${unique(cle)}`))
  })

  test('sommaire : le domaine lu est signalé, puis plus aucun une fois remonté d’un bond en haut', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/explorer/professionnels')
    await attendreHydration(page)
    const enCours = page.getByRole('navigation', { name: 'Aller à un domaine' }).locator('[aria-current="true"]')
    await expect(enCours).toHaveCount(0)
    await page.locator('#groupe-photo-video-evenementiel').evaluate((titre) => window.scrollTo(0, titre.getBoundingClientRect().top + window.scrollY - 200))
    await expect(enCours).toHaveText(/Photo, vidéo et événementiel/)
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(enCours).toHaveCount(0)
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
    const vues = page.getByRole('navigation', { name: 'Choisir une vue' })
    await expect(vues.getByRole('link', { name: 'De A à Z' })).toHaveAttribute('aria-current', 'true')
    await expect(vues.locator('[aria-current="true"]')).toHaveCount(1)
  })

  test('la phrase resserre la liste par domaine, puis par nom ; chaque filtre se retire', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels')
    await attendreHydration(page)
    await page.getByLabel('Domaine', { exact: true }).selectOption('droit-justice')
    await expect(page).toHaveURL('/explorer/professionnels?domaine=droit-justice')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Droit et justice')
    expect(await explorer.vitrinesVisibles()).toEqual(['q1', 'q2'].map(unique))
    await page.getByLabel(/Nom ou métier/).fill(`nkolo${T}`)
    await page.getByRole('button', { name: 'Chercher ce nom' }).click()
    await expect(page).toHaveURL(`/explorer/professionnels?domaine=droit-justice&q=nkolo${T}`)
    // L'adresse change juste avant la page : la puce du nom dit que la nouvelle liste est là.
    await expect(page.getByRole('link', { name: `Retirer le filtre : « nkolo${T} »` })).toBeVisible()
    expect(await explorer.vitrinesVisibles()).toEqual([unique('q2')])
    expect(await directivesRobots(page)).toContain(NOINDEX_SUIVRE)
    await page.getByRole('link', { name: 'Retirer le filtre : Droit et justice' }).click()
    await expect(page).toHaveURL(`/explorer/professionnels?q=nkolo${T}`)
  })

  test('une page au-delà de la dernière répond 404', async ({ page }) => {
    for (const chemin of ['/explorer/professionnels?page=15', '/explorer/services?page=15']) expect((await page.goto(chemin))?.status(), chemin).toBe(404)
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

  test('planche entière : prix formatés, du moins cher au plus cher, « Gratuit » et « Sur devis » à la fin ; compteurs des tranches', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/services?vue=tout')
    const prix = async (cle: string): Promise<string> => espacesNormaux(await explorer.ligneService(titreService(cle)).innerText())
    expect(await prix('p1')).toContain('24 999 XAF')
    expect(await prix('p2')).toContain('25 000 XAF')
    expect(await prix('p3')).toContain('100 000 XAF')
    expect(await prix('q1')).toContain('100 001 XAF')
    expect(await prix('q2')).toContain('Gratuit')
    expect(await prix('q2')).not.toContain('XAF')
    expect(await prix('r1')).toContain('Sur devis')
    expect(await prix('r1')).not.toContain('XAF')
    const ordre = (await explorer.servicesVisibles()).map((chemin) => chemin.split('/svc-')[1])
    expect(ordre.slice(0, 4)).toEqual(['p1', 'p2', 'p3', 'q1'])
    expect(ordre.slice(4).sort()).toEqual(['q2', 'r1'])
    await explorer.goto('/explorer/services')
    const budget = page.getByRole('navigation', { name: 'Votre budget' })
    await expect(budget.getByRole('link', { name: /Moins de 25 000/ })).toContainText('1 service')
    await expect(budget.getByRole('link', { name: /25 000 à 100 000/ })).toContainText('2 services')
    await expect(budget.getByRole('link', { name: /Plus de 100 000/ })).toContainText('1 service')
  })
})

test.describe('/explorer/services : filtres par domaine et par lieu', () => {
  test('domaine et ville resserrent la liste, un choix sans résultat est désactivé, chaque filtre se retire', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/services')
    await attendreHydration(page)
    // Avec JavaScript, chaque choix s'applique aussitôt : pas de bouton.
    await expect(page.getByRole('button', { name: 'Voir les services' })).toBeHidden()
    await page.getByLabel('Domaine', { exact: true }).selectOption('droit-justice')
    await expect(page).toHaveURL('/explorer/services?domaine=droit-justice')
    await page.getByLabel('Ville ou pays').selectOption('cm-yaounde')
    await expect(page).toHaveURL('/explorer/services?domaine=droit-justice&lieu=cm-yaounde')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Droit et justice à Yaoundé')
    expect((await explorer.servicesVisibles()).sort()).toEqual(['q1', 'q2'].map((cle) => `/${unique(cle)}/services/svc-${cle}`).sort())
    // q1 vaut 100 001 XAF et q2 est gratuit : les deux tranches du bas seraient des impasses.
    const budget = page.getByLabel('Budget, en XAF ou XOF')
    await expect(budget.locator('option[value="moins-25000"]')).toBeDisabled()
    await expect(budget.locator('option[value="25000-100000"]')).toBeDisabled()
    await expect(budget.locator('option[value="plus-100000"]')).toBeEnabled()
    expect(await directivesRobots(page)).toContain(NOINDEX_SUIVRE)

    await page.getByRole('link', { name: 'Retirer le filtre : Droit et justice' }).click()
    await expect(page).toHaveURL('/explorer/services?lieu=cm-yaounde')
  })

  test('une valeur d’adresse inconnue reste visible, sans page ajoutée à l’historique : Retour ramène à la page d’avant', async ({ page }) => {
    await page.goto('/explorer/services')
    await attendreHydration(page)
    await page.goto('/explorer/services?domaine=nexiste-pas')
    await attendreHydration(page)
    const avant = await page.evaluate(() => window.history.length)
    await expect(page.getByLabel('Domaine', { exact: true })).toHaveValue('nexiste-pas')
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveURL('/explorer/services?domaine=nexiste-pas')
    expect(await page.evaluate(() => window.history.length)).toBe(avant)
    await page.goBack()
    await expect(page).toHaveURL('/explorer/services')
  })

  test('au clavier, parcourir une liste fermée ne lance qu’une demande, à la fin', async ({ page }) => {
    await page.goto('/explorer/realisations')
    await attendreHydration(page)
    await page.goto('/explorer/professionnels')
    await attendreHydration(page)
    const demandes: string[] = []
    page.on('request', (requete) => {
      if (new URL(requete.url()).pathname === '/api/explorer/professionnels') demandes.push(requete.url())
    })
    const domaine = page.getByLabel('Domaine', { exact: true })
    await domaine.focus()
    for (let i = 0; i < 3; i += 1) await domaine.press('ArrowDown')
    // Le troisième domaine qui a quelqu'un ; les autres sont désactivés.
    await expect(page).toHaveURL('/explorer/professionnels?domaine=photo-video-evenementiel')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Photo, vidéo et événementiel')
    expect(demandes).toHaveLength(1)
    // La liste garde le focus d'une page à l'autre.
    await expect(domaine).toBeFocused()
  })

  test('« Votre budget » : chaque tranche mène à la planche de ses services', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/services')
    await page.getByRole('navigation', { name: 'Votre budget' }).getByRole('link', { name: /Plus de 100 000/ }).click()
    await expect(page).toHaveURL('/explorer/services?tranche=plus-100000')
    await expect(page.getByRole('main').getByRole('article')).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('article')).toContainText(titreService('q1'))
  })

  test('sans JavaScript, la phrase a son bouton et mène à la même planche', async ({ browser }) => {
    const { contexte, page } = await pageSansJavaScript(browser)
    await page.goto('/explorer/services')
    await page.getByLabel('Domaine', { exact: true }).selectOption('droit-justice')
    await page.getByRole('button', { name: 'Voir les services' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Droit et justice')
    expect((await new ExplorerPage(page, T).servicesVisibles()).sort()).toEqual(['q1', 'q2'].map((cle) => `/${unique(cle)}/services/svc-${cle}`).sort())
    await contexte.close()
  })

  test('trop de demandes (429) : un message et un nouvel essai dans la page, jamais une page d’erreur', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels')
    await attendreHydration(page)
    await page.route('**/api/explorer/services**', (route) => route.fulfill({ status: 429, contentType: 'application/json', body: '{"statusCode":429}' }))
    await page.getByRole('banner').getByRole('link', { name: 'Services' }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Des services, avec leur prix')
    await expect(page.getByRole('alert')).toContainText('Les services ne s’affichent pas.')
    await page.unroute('**/api/explorer/services**')
    await page.getByRole('button', { name: 'Réessayer' }).click()
    await expect(page.getByRole('alert')).toHaveCount(0)
    expect(await explorer.servicesVisibles()).toHaveLength(CLES_EXPLORABLES.length)
  })
})

test.describe('jamais une impasse', () => {
  test('recherche filtrée : le titre dit la ville, le filtre se retire, « Chercher partout » mène à des résultats', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto(`/explorer/recherche?q=Eyenga${T}&ville=douala`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Résultats pour « Eyenga${T} » à Douala`)
    const main = page.getByRole('main')
    // Personne à Douala : on le dit, et la même demande ailleurs est déjà là, sans clic de plus.
    await expect(main.getByRole('heading', { level: 2, name: `Aucun professionnel « Eyenga${T} » à Douala. Ailleurs :` })).toBeVisible()
    expect(await explorer.vitrinesVisibles()).toEqual([unique('q1')])
    const partout = `/explorer/recherche?q=Eyenga${T}&lieu=partout`
    await expect(main.getByRole('link', { name: 'Retirer le filtre : Douala' })).toHaveAttribute('href', partout)
    await main.getByRole('link', { name: 'Chercher partout' }).click()
    await expect(page).toHaveURL(partout)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Résultats pour « Eyenga${T} »`)
    expect(await explorer.vitrinesVisibles()).toEqual([unique('q1')])
  })

  test('une ville écrite dans la saisie devient un filtre retirable ; un nom trouvé montre l’accroche', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto(`/explorer/recherche?q=${encodeURIComponent(`Mbarga${T} à Douala`)}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Résultats pour « Mbarga${T} » à Douala`)
    expect(await explorer.vitrinesVisibles()).toEqual([unique('p2')])
    const carte = page.getByRole('main').getByRole('listitem').filter({ has: page.locator(`a[href="/${unique('p2')}"]`) })
    // Trouvé par son nom : aucun service ne répond à la demande, la carte montre donc l'accroche, jamais un prix sans rapport.
    await expect(carte).toContainText(`Accroche de Marc Mbarga${T}`)
    await expect(carte).not.toContainText('XAF')
    // Le nom est un titre : on passe d'une personne à l'autre au clavier avec un lecteur d'écran.
    await expect(carte.getByRole('heading', { level: 2 })).toContainText(`Mbarga${T}`)
    await expect(page.getByRole('link', { name: 'Retirer le filtre : Douala' })).toHaveAttribute('href', `/explorer/recherche?q=Mbarga${T}&lieu=partout`)
  })

  test('recherche sans résultat nulle part : « Voir les professionnels » d’abord, et de vraies vitrines', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/recherche?q=zzqxwv')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aucun résultat pour « zzqxwv »')
    await expect(page.getByRole('main').getByRole('link', { name: 'Voir les professionnels' })).toHaveAttribute('href', '/explorer/professionnels')
    expect((await explorer.vitrinesVisibles()).length).toBeGreaterThan(0)
  })

  test('trouvé par son service : la carte montre ce service et son prix', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto(`/explorer/recherche?q=${encodeURIComponent(`${titreService('p2')} à Douala`)}`)
    expect(await explorer.vitrinesVisibles()).toEqual([unique('p2')])
    const carte = page.getByRole('main').getByRole('listitem').filter({ has: page.locator(`a[href="/${unique('p2')}"]`) })
    await expect(carte).toContainText(titreService('p2'))
    expect(espacesNormaux(await carte.innerText())).toContain('25 000 XAF')
  })

  test('à 390 px, le nom, le service et le prix du premier résultat se lisent sans défiler', async ({ page }) => {
    const ecran = { width: 390, height: 844 }
    await page.setViewportSize(ecran)
    await page.goto(`/explorer/recherche?q=${encodeURIComponent('photographe à Douala')}`)
    const premier = page.getByRole('main').getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2 }) }).first()
    const prix = await premier.getByText(/XAF/).boundingBox()
    const barre = await page.getByRole('navigation', { name: 'Navigation d’Explorer, mobile' }).boundingBox()
    expect((prix?.y ?? ecran.height) + (prix?.height ?? 0)).toBeLessThan(barre?.y ?? 0)
  })

  test('un mot inconnu mais ressemblant : « Vouliez-vous dire » mène à une recherche qui a des résultats', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/recherche?q=photogravure')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Aucun résultat pour « photogravure »')
    const main = page.getByRole('main')
    await expect(main.getByText('Vouliez-vous dire')).toBeVisible()
    await main.getByRole('link', { name: '« photographe »' }).click()
    await expect(page).toHaveURL('/explorer/recherche?q=photographe')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Résultats pour « photographe »')
    expect((await explorer.vitrinesVisibles()).sort()).toEqual(['p1', 'p2', 'p3'].map(unique).sort())
    // Le métier cherché n'est pas un domaine « proche ».
    await expect(main.locator('a[href="/explorer/categories/photographe"]')).toHaveCount(0)
  })

  test('personne ne réunit tous les mots : les résultats sont annoncés comme proches', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto(`/explorer/recherche?q=${encodeURIComponent(`Tchoua${T} zzqxwv Developpeur${T}`)}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Résultats proches pour « Tchoua${T} zzqxwv Developpeur${T} »`)
    await expect(page.getByRole('main').getByText('Personne ne réunit tous ces mots.')).toBeVisible()
    expect(await explorer.vitrinesVisibles()).toContain(unique('r1'))
  })

  test('six résultats ou plus : la phrase resserre la recherche par domaine, et garde la saisie', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto(`/explorer/recherche?q=${T}`)
    await attendreHydration(page)
    await page.getByLabel('Domaine', { exact: true }).selectOption('droit-justice')
    await expect(page).toHaveURL(`/explorer/recherche?q=${T}&categorie=droit-justice`)
    await expect(page.getByRole('link', { name: 'Retirer le filtre : Droit et justice' })).toHaveAttribute('href', `/explorer/recherche?q=${T}`)
    expect((await explorer.vitrinesVisibles()).sort()).toEqual(['q1', 'q2'].map(unique).sort())
  })

  test('le pied de page ne mène qu’à des pages qui existent', async ({ page, request }) => {
    await page.goto('/explorer')
    const hrefs = await page.getByRole('contentinfo').getByRole('link').evaluateAll((liens) => [...new Set(liens.map((lien) => lien.getAttribute('href') ?? ''))])
    expect(hrefs.length).toBeGreaterThan(6)
    for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200)
  })

  test('une ville ouverte sans vitrine répond 200, le dit, et propose ses voisines', async ({ page }) => {
    const reponse = await page.goto('/explorer/lieux/cm/bertoua')
    expect(reponse?.status()).toBe(200)
    await expect(page.getByText('Aucune vitrine à Bertoua pour le moment')).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: /^Douala/ })).toHaveAttribute('href', '/explorer/lieux/cm/douala')
    await expect(page.getByRole('main').getByText(/(^|\D)0 vitrine/)).toHaveCount(0)
  })

  for (const chemin of ['/explorer/categories/nexiste-pas', '/explorer/realisations/nexiste-pas']) {
    test(`${chemin} : 404, mais avec l’en-tête, la recherche et le pied de page d’Explorer`, async ({ page }) => {
      const reponse = await page.goto(chemin)
      expect(reponse?.status()).toBe(404)
      await expect(page.getByRole('banner').getByRole('link', { name: 'jesuis.pro, Explorer' })).toBeVisible()
      await expect(page.getByRole('search')).toBeVisible()
      await expect(page.getByRole('contentinfo')).toBeVisible()
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    })
  }

  test('/explorer/professionnels : la photo mène à la vitrine, comme toute la fiche', async ({ page }) => {
    const explorer = new ExplorerPage(page, T)
    await explorer.goto('/explorer/professionnels')
    const photo = explorer.ficheDe(unique('q1')).locator('img').first()
    await photo.scrollIntoViewIfNeeded()
    const cible = await photo.evaluate((image) => {
      const boite = image.getBoundingClientRect()
      return document.elementFromPoint(boite.x + boite.width / 2, boite.y + boite.height / 2)?.closest('a')?.getAttribute('href')
    })
    expect(cible).toBe(`/${unique('q1')}`)
  })
})

test.describe('barre du haut entre téléphone et grand écran', () => {
  for (const largeur of [768, 900, 1000, 1024]) {
    test(`${largeur} px : logo visible, « Créer ma vitrine » sur une ligne, aucun débordement`, async ({ page }) => {
      await page.setViewportSize({ width: largeur, height: 900 })
      await page.goto('/explorer')
      const entete = page.getByRole('banner')
      const logo = await entete.getByRole('link', { name: 'jesuis.pro, Explorer' }).boundingBox()
      expect(logo?.width ?? 0).toBeGreaterThan(80)
      const bouton = await entete.getByRole('link', { name: 'Créer ma vitrine' }).boundingBox()
      expect(bouton?.height ?? 99).toBeLessThanOrEqual(48)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
      // Une seule navigation à la fois : en haut à partir de 1024 px, en bas en dessous.
      await expect(page.getByRole('navigation', { name: 'Navigation d’Explorer', exact: true })).toBeVisible({ visible: largeur >= 1024 })
      await expect(page.getByRole('navigation', { name: 'Navigation d’Explorer, mobile' })).toBeVisible({ visible: largeur < 1024 })
    })
  }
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

// En dernier : ces réalisations s'ajoutent à l'accueil et au plan du site.
test.describe('/explorer/realisations', () => {
  test('sans réalisation : 200, noindex, et une sortie vers les professionnels', async ({ page }) => {
    const reponse = await page.goto('/explorer/realisations')
    expect(reponse?.status()).toBe(200)
    expect(await directivesRobots(page)).toContain(NOINDEX_SUIVRE)
    await expect(page.getByText('Aucune réalisation à montrer pour le moment')).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: 'Voir les professionnels' })).toHaveAttribute('href', '/explorer/professionnels')
  })

  test('un mur où chaque image mène à la vitrine de son auteur, filtrable, indexable, lié depuis l’en-tête, le pied, l’accueil et le plan du site', async ({ page, request }) => {
    for (const cle of ['p1', 'p2', 'q1', 'n1']) {
      await db().query(
        `INSERT INTO realisations (id, vitrine_id, slug, titre, image_media_id) SELECT $1, id, $2, $3, photo_media_id FROM vitrines WHERE username = $4`,
        [randomUUID(), `real-${cle}`, `Realisation ${cle} ${T}`, unique(cle)],
      )
    }
    await viderCachesExplorer()
    const reponse = await page.goto('/explorer/realisations')
    expect(reponse?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Les réalisations')
    await expect(page).toHaveTitle(/^Réalisations de professionnels \| /)
    expect(await canoniqueChemin(page)).toBe('/explorer/realisations')
    expect(await directivesRobots(page)).not.toContain(NOINDEX_SUIVRE)
    const explorer = new ExplorerPage(page, T)
    // n1 est exclue d'Explorer : sa réalisation n'y est pas.
    expect((await explorer.vitrinesVisibles()).sort()).toEqual(['p1', 'p2', 'q1'].map(unique).sort())
    const main = page.getByRole('main')
    for (const cle of ['p1', 'p2', 'q1']) await expect(main.getByRole('img', { name: `Realisation ${cle} ${T}` })).toHaveCount(1)
    await expect(main.getByText(new RegExp(`Avocat${T}, Yaoundé`))).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Navigation d’Explorer', exact: true }).getByRole('link', { name: 'Réalisations' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Réalisations' })).toHaveAttribute('href', '/explorer/realisations')

    await page.goto('/explorer/realisations?domaine=droit-justice')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Droit et justice')
    expect(await explorer.vitrinesVisibles()).toEqual([unique('q1')])
    expect(await directivesRobots(page)).toContain(NOINDEX_SUIVRE)
    expect((await page.goto('/explorer/realisations?page=2'))?.status()).toBe(404)

    // L'accueil garde sa réponse quelques secondes côté serveur (PARTAGE_SERVEUR_MS) : on le relit jusqu'à voir les nouvelles réalisations.
    await expect(async () => {
      await page.goto('/explorer')
      await expect(page.getByRole('main').getByRole('link', { name: 'Toutes les réalisations' })).toHaveAttribute('href', '/explorer/realisations', { timeout: 1_000 })
    }).toPass({ timeout: 30_000 })
    const { urls } = (await (await request.get('/api/__sitemap__/explorer')).json()) as { urls: Array<{ loc: string }> }
    expect(urls.map(({ loc }) => new URL(loc, BASE_URL).pathname)).toContain('/explorer/realisations')
  })
})
