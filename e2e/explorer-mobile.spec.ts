import { expect, test } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'
import { servirImages } from './helpers/explorer'
import { attendreHydration } from './helpers/hydratation'
import { BASE_URL } from './helpers/session'

// Explorer v1 : /explorer à 390 px (mobile d'abord) : pas de défilement horizontal, barre d'onglets du bas, hero lisible, fils du hero en image
// fixe (aucune boucle d'animation), comme sur tablette ; animés sur grand écran, sauf avec `prefers-reduced-motion: reduce`. Aucune donnée semée : ces critères ne
// dépendent pas du contenu.

const MOBILE = { width: 390, height: 844 }
const TABLETTE = { width: 768, height: 1024 }
const TABLETTE_COUCHEE = { width: 1180, height: 820 }
const BUREAU = { width: 1280, height: 800 }
const DELAI_OBSERVATION_MS = 600

/** Compte les appels à requestAnimationFrame (dont ceux de la boucle `boucle` des fils du hero, nom conservé en développement). */
const COMPTEUR_RAF = `
  window.__raf = { total: 0, boucle: 0 };
  const origine = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (rappel) => {
    window.__raf.total += 1;
    if (rappel.name === 'boucle') window.__raf.boucle += 1;
    return origine(rappel);
  };
`

interface CompteurRaf { total: number, boucle: number }

async function ouvrir(browser: Browser, reducedMotion: 'reduce' | 'no-preference', ecran = MOBILE) {
  const tactile = ecran !== BUREAU
  const contexte = await browser.newContext({ baseURL: BASE_URL, viewport: ecran, reducedMotion, hasTouch: tactile, isMobile: tactile })
  await contexte.addInitScript(COMPTEUR_RAF)
  const page = await contexte.newPage()
  await servirImages(page)
  await page.goto('/explorer')
  await attendreHydration(page)
  return { contexte, page }
}

async function lireRaf(page: Page): Promise<CompteurRaf> {
  return page.evaluate(() => (window as unknown as { __raf: CompteurRaf }).__raf)
}

test.describe('/explorer à 390 px', () => {
  test('la page ne défile pas horizontalement et la barre d’onglets du bas montre 4 entrées', async ({ browser }) => {
    const { contexte, page } = await ouvrir(browser, 'no-preference')
    const largeurs = await page.evaluate(() => ({ contenu: document.documentElement.scrollWidth, fenetre: window.innerWidth }))
    expect(largeurs.contenu).toBeLessThanOrEqual(largeurs.fenetre)

    const onglets = page.getByRole('navigation', { name: /Navigation d.Explorer, mobile/ })
    await expect(onglets).toBeVisible()
    await expect(onglets.getByRole('link')).toHaveText(['Explorer', 'Professionnels', 'Services', 'Domaines'])
    // Collée au bas de l'écran et au-dessus du contenu.
    const boite = await onglets.boundingBox()
    expect(boite?.y ?? 0).toBeGreaterThan(MOBILE.height - (boite?.height ?? 0) - 2)
    expect(boite?.width ?? 0).toBeGreaterThanOrEqual(MOBILE.width - 1)
    await contexte.close()
  })

  test('le hero : titre lisible (visible, non recouvert), fils dessinés une fois, sans boucle d’animation', async ({ browser }) => {
    const { contexte, page } = await ouvrir(browser, 'no-preference')
    const titre = page.getByRole('heading', { level: 1, name: 'Les bonnes personnes. Pour les bons projets.' })
    await expect(titre).toBeVisible()
    // Le titre n'est recouvert par aucun autre élément (voile et canvas sont derrière) : le point central pointe sur le titre.
    const recouvert = await titre.evaluate((element) => {
      const boite = element.getBoundingClientRect()
      const sommet = document.elementFromPoint(boite.left + boite.width / 2, boite.top + Math.min(boite.height / 2, 20))
      return sommet === null || !element.contains(sommet)
    })
    expect(recouvert, 'un élément recouvre le titre').toBe(false)
    const opaque = await titre.evaluate((element) => Number(getComputedStyle(element).opacity))
    expect(opaque).toBe(1)

    const canvas = page.locator('main canvas')
    await expect(canvas).toHaveCount(1)
    await expect(canvas).toHaveAttribute('aria-hidden', 'true')
    // Le canvas apparaît en fondu après son premier dessin.
    await expect(canvas).toHaveClass(/opacity-100!/)
    // Le champ de recherche se touche sans rien lancer.
    await page.getByRole('searchbox', { name: 'Décrivez ce dont vous avez besoin' }).fill('photo')
    await page.evaluate((delai) => new Promise<void>((fin) => { setTimeout(fin, delai) }), DELAI_OBSERVATION_MS)
    expect((await lireRaf(page)).boucle, 'aucune boucle des fils sur téléphone').toBe(0)
    await contexte.close()
  })

  test('une recherche faite : la saisie, le lieu et le bouton tiennent sur une ligne, sans débordement', async ({ browser }) => {
    const { contexte, page } = await ouvrir(browser, 'no-preference')
    await page.goto('/explorer/recherche?q=photographe')
    const champ = page.getByRole('main').getByRole('search')
    const boite = await champ.boundingBox()
    expect(boite?.height ?? 99).toBeLessThanOrEqual(68)
    for (const controle of [champ.getByRole('searchbox'), champ.getByLabel('Lieu'), champ.getByRole('button', { name: 'Explorer' })]) {
      const taille = await controle.boundingBox()
      expect(taille?.height ?? 0).toBeGreaterThanOrEqual(44)
      expect(taille?.width ?? 0).toBeGreaterThanOrEqual(44)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await contexte.close()
  })

  test('le fil d’Ariane se réduit au retour vers le parent, sur une ligne', async ({ browser }) => {
    const { contexte, page } = await ouvrir(browser, 'no-preference')
    await page.goto('/explorer/categories/photographe')
    const visibles = page.getByRole('navigation', { name: 'Fil d’Ariane' }).getByRole('listitem').filter({ visible: true })
    await expect(visibles).toHaveCount(1)
    await expect(visibles.getByRole('link')).toHaveAttribute('href', /^\/explorer\/categories\/[a-z0-9-]+$/)
    expect((await visibles.boundingBox())?.height ?? 99).toBeLessThanOrEqual(48)
    await contexte.close()
  })
})

test.describe('/explorer sur tablette', () => {
  for (const [nom, ecran] of [['debout, 768 px', TABLETTE], ['couchée, 1180 px', TABLETTE_COUCHEE]] as const) {
    test(`${nom} : les fils sont dessinés une fois, sans boucle d’animation`, async ({ browser }) => {
      const { contexte, page } = await ouvrir(browser, 'no-preference', ecran)
      await expect(page.locator('main canvas')).toHaveClass(/opacity-100!/)
      await page.evaluate((delai) => new Promise<void>((fin) => { setTimeout(fin, delai) }), DELAI_OBSERVATION_MS)
      expect((await lireRaf(page)).boucle).toBe(0)
      await contexte.close()
    })
  }
})

test.describe('/explorer à 1280 px', () => {
  test('les fils du hero s’animent', async ({ browser }) => {
    const { contexte, page } = await ouvrir(browser, 'no-preference', BUREAU)
    await expect(page.locator('main canvas')).toHaveClass(/opacity-100!/)
    await expect.poll(async () => (await lireRaf(page)).boucle, { message: 'boucle des fils active' }).toBeGreaterThan(5)
    await contexte.close()
  })

  test('avec prefers-reduced-motion: reduce : le canvas est dessiné une fois, aucune boucle requestAnimationFrame ne tourne', async ({ browser }) => {
    const { contexte, page } = await ouvrir(browser, 'reduce', BUREAU)
    expect(await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)
    const canvas = page.locator('main canvas')
    await expect(canvas).toHaveCount(1)
    await expect(canvas).toHaveClass(/opacity-100!/)
    // Le titre reste lisible.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    // Observation négative : après le premier dessin, le nombre d'appels ne bouge plus pendant une fenêtre d'observation.
    await page.waitForLoadState('networkidle')
    const avant = await lireRaf(page)
    await page.evaluate((delai) => new Promise<void>((fin) => { setTimeout(fin, delai) }), DELAI_OBSERVATION_MS)
    const apres = await lireRaf(page)
    expect(apres.boucle, 'la boucle des fils ne doit jamais démarrer').toBe(0)
    expect(apres.total, 'aucun requestAnimationFrame pendant la fenêtre d’observation').toBe(avant.total)
    await contexte.close()
  })
})
