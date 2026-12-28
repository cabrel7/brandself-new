import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { PREFIXE_USERNAME_DEMO } from '../shared/demo'
import {
  METIERS, VILLES, directivesRobots, jetonUnique, purgerExplorer, semerVitrine, usernameDe, viderCachesExplorer,
} from './helpers/explorer'
import { db, fermerConnexions } from './helpers/session'

// Vitrines de démonstration en ligne : tant qu'une vitrine `demo-…` existe, TOUTES les pages d'Explorer sont en `noindex, nofollow`
// (balise ET en-tête), même celles qui atteignent le seuil d'indexation. Le middleware marque la requête, la page en tire sa directive.
// Une première version posait l'en-tête dans le middleware : le module robots l'écrase en production, seule la directive de la page compte.
// 3 vraies vitrines (le seuil d'indexation) puis une vitrine de démonstration, ajoutée puis retirée.

const T = jetonUnique()
const SEUIL = 3
const NOINDEX_TOTAL = 'noindex, nofollow'
const PAGES = ['/explorer', '/explorer/professionnels', '/explorer/services'] as const
/** La présence de démonstration est relue au plus toutes les 5 s côté serveur. */
const ATTENTE_MS = 20_000
const cle = (i: number): string => `r${i}`
const CLE_DEMO = 'demo'

test.beforeAll(async () => {
  test.setTimeout(120_000)
  await purgerExplorer()
  for (let i = 1; i <= SEUIL; i++) {
    await semerVitrine({
      jeton: T,
      cle: cle(i),
      prenom: 'Prenom',
      nom: `Reel${i}${T}`,
      metier: `Photographe${T}`,
      metierId: METIERS.photographe.id,
      ville: VILLES.douala,
      services: [{ cle: cle(i), titre: `Service ${cle(i)} ${T}`, tarif: 'payant', prix: 30_000 + i }],
    })
  }
  await viderCachesExplorer()
})

test.afterAll(async () => {
  await purgerExplorer()
  await fermerConnexions()
})

interface DirectivesPage { meta: string, entete: string | null }

async function lireDirectives(page: Page, chemin: string): Promise<DirectivesPage> {
  const reponse = await page.goto(chemin)
  expect(reponse?.status(), chemin).toBe(200)
  return { meta: (await directivesRobots(page)).join(' | '), entete: reponse?.headers()['x-robots-tag'] ?? null }
}

test.describe('Explorer et vitrines de démonstration', () => {
  test('les pages restent indexables, passent en noindex, nofollow quand une vitrine demo- existe, puis redeviennent indexables', async ({ page }) => {
    await test.step('sans vitrine de démonstration : indexables', async () => {
      for (const chemin of PAGES) {
        await expect.poll(async () => (await lireDirectives(page, chemin)).meta, { message: chemin, timeout: ATTENTE_MS, intervals: [1000] }).not.toContain('noindex')
      }
    })

    await test.step('avec une vitrine demo- : noindex, nofollow dans la balise et dans l’en-tête', async () => {
      await semerVitrine({
        jeton: T,
        cle: CLE_DEMO,
        username: `${PREFIXE_USERNAME_DEMO}${T}`,
        prenom: 'Awa',
        nom: `Demo${T}`,
        metier: `Photographe${T}`,
        metierId: METIERS.photographe.id,
        ville: VILLES.douala,
        services: [{ cle: CLE_DEMO, titre: `Service demo ${T}`, tarif: 'gratuit' }],
      })
      await viderCachesExplorer()
      for (const chemin of PAGES) {
        await expect.poll(async () => (await lireDirectives(page, chemin)).meta, { message: chemin, timeout: ATTENTE_MS, intervals: [1000] }).toContain(NOINDEX_TOTAL)
        const apres = await lireDirectives(page, chemin)
        expect(apres.entete, `${chemin} : en-tête`).toBe(NOINDEX_TOTAL)
      }
    })

    await test.step('la vitrine de démonstration elle-même : noindex, nofollow', async () => {
      const apres = await lireDirectives(page, `/${PREFIXE_USERNAME_DEMO}${T}`)
      expect(apres.meta).toContain(NOINDEX_TOTAL)
      expect(apres.entete).toBe(NOINDEX_TOTAL)
    })

    await test.step('après suppression de la vitrine demo- : indexables de nouveau, sans changer de code', async () => {
      await db().query('DELETE FROM users WHERE email = $1', [`${usernameDe(T, CLE_DEMO)}@exemple.com`])
      await viderCachesExplorer()
      for (const chemin of PAGES) {
        await expect.poll(async () => (await lireDirectives(page, chemin)).meta, { message: chemin, timeout: ATTENTE_MS, intervals: [1000] }).not.toContain('noindex')
      }
    })
  })
})
