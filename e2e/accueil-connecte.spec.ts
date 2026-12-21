import { expect, test } from '@playwright/test'
import { fermerConnexions, seConnecter } from './helpers/session'
import type { Session } from './helpers/session'
import { ouvrirContexte } from './helpers/ia'

// Un utilisateur déjà connecté qui ouvre jesuis.pro arrive dans son studio ; un visiteur anonyme voit la landing.

let session: Session

test.beforeAll(async ({ playwright }) => {
  session = await seConnecter(playwright)
})

test.afterAll(async () => {
  await session.api.dispose()
  await fermerConnexions()
})

test.describe('accueil et utilisateur connecté', () => {
  test('un visiteur anonyme reste sur la landing', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('un utilisateur connecté qui ouvre « / » arrive dans le studio', async ({ browser }) => {
    const contexte = await ouvrirContexte(browser, session)
    const page = await contexte.newPage()

    await page.goto('/')

    await expect(page).toHaveURL(/\/studio(\/|$|\?)/, { timeout: 30_000 })
    await contexte.close()
  })

  test('un utilisateur connecté peut toujours lire la page des tarifs', async ({ browser }) => {
    const contexte = await ouvrirContexte(browser, session)
    const page = await contexte.newPage()

    await page.goto('/tarifs')

    await expect(page).toHaveURL(/\/tarifs$/)
    await contexte.close()
  })
})
