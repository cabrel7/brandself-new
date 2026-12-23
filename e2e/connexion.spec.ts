import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { Pool } from 'pg'
import { fermerAdmin, libererLimitesOtp } from './helpers/admin'

function lireEnv(nom: string): string {
  // L'environnement du process prime (CI, base jetable) : même source que le serveur testé.
  const depuisProcess = process.env[nom]
  if (depuisProcess) return depuisProcess
  const contenu = readFileSync('.env', 'utf-8')
  const ligne = contenu.split('\n').find((l) => l.startsWith(`${nom}=`))
  if (!ligne) {
    throw new Error(`Variable ${nom} absente de .env`)
  }
  return ligne.slice(nom.length + 1).trim()
}

const pool = new Pool({ connectionString: lireEnv('DATABASE_URL') })

// Better Auth stocke l'identifiant préfixé : `sign-in-otp-<email>` (email-otp) et
// `phone-number-otp-<numéro>` (phone-number, version actuelle) ; la valeur est
// `<code>:<essais>`.
async function lireDernierCode(
  identifiant: string,
  canal: 'email' | 'telephone' = 'email',
): Promise<string> {
  const cle = canal === 'email' ? `sign-in-otp-${identifiant}` : `phone-number-otp-${identifiant}`
  const resultat = await pool.query(
    'SELECT value FROM verifications WHERE identifier = $1 ORDER BY created_at DESC LIMIT 1',
    [cle],
  )
  const valeur = resultat.rows[0]?.value
  const code = typeof valeur === 'string' ? valeur.split(':')[0] : undefined
  if (!code || code.length !== 6) {
    throw new Error(`Code OTP introuvable en base pour ${identifiant}`)
  }
  return code
}

// L'hydratation est lente sur cette machine (compilation à la demande) :
// sans cette attente, le clic déclenche la soumission native du formulaire.
async function attendreHydration(page: import('@playwright/test').Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const racine = document.getElementById('__nuxt') as
        | (HTMLElement & { __vue_app__?: unknown })
        | null
      return Boolean(racine?.__vue_app__)
    },
    undefined,
    { timeout: 90_000 },
  )
}

async function seConnecterParEmail(page: import('@playwright/test').Page, email: string): Promise<void> {
  // Derrière `nuxt dev`, tous les POST partagent un compteur d'IP unique (10 envois / min) : la position de ce test dans une partie de la CI
  // (découpage `--shard`) ne doit pas décider s'il reçoit un 429. Manipulation de test explicite, jamais en production.
  await libererLimitesOtp()
  await page.goto('/connexion')
  await attendreHydration(page)
  await page.getByLabel('Adresse email').fill(email)
  await page.getByRole('button', { name: 'Recevoir un code' }).click()
  await expect(page).toHaveURL(/\/connexion\/code/)
  const code = await lireDernierCode(email)
  const cases = page.locator('.cases input')
  for (let i = 0; i < 6; i += 1) {
    await cases.nth(i).fill(code[i])
  }
  await page.getByRole('button', { name: 'Valider' }).click()
  // Premier passage de la partie : le serveur de développement compile /studio puis /onboarding à la demande (lent en CI).
  await expect(page).toHaveURL(/\/onboarding/, { timeout: 60_000 })
}

test('parcours complet : email → code → onboarding', async ({ page }) => {
  const email = `e2e-${Date.now()}@exemple.com`
  await seConnecterParEmail(page, email)
  // S8 : l'inscription guidée s'ouvre sur l'étape 1, dont le titre est « Qui êtes-vous ? ».
  await expect(page.getByRole('heading', { level: 1, name: 'Qui êtes-vous ?' })).toBeVisible()
})

test('parcours complet : téléphone → code → onboarding', async ({ page }) => {
  const telephone = `+2376${Date.now().toString().slice(-8)}`
  await page.goto('/connexion')
  await attendreHydration(page)
  await page.getByRole('tab', { name: 'Téléphone' }).click()
  await page.getByLabel('Numéro de téléphone').fill(telephone.slice(4))
  await page.getByRole('button', { name: 'Recevoir un code' }).click()
  await expect(page).toHaveURL(/\/connexion\/code/)
  const code = await lireDernierCode(telephone, 'telephone')
  const cases = page.locator('.cases input')
  for (let i = 0; i < 6; i += 1) {
    await cases.nth(i).fill(code[i])
  }
  await page.getByRole('button', { name: 'Valider' }).click()
  await expect(page).toHaveURL(/\/onboarding/)
  await expect(page.getByRole('heading', { level: 1, name: 'Qui êtes-vous ?' })).toBeVisible()
})

test('mauvais code : message avec essais restants', async ({ page }) => {
  const email = `e2e-echec-${Date.now()}@exemple.com`
  await page.goto('/connexion')
  await attendreHydration(page)
  await page.getByLabel('Adresse email').fill(email)
  await page.getByRole('button', { name: 'Recevoir un code' }).click()
  await expect(page).toHaveURL(/\/connexion\/code/)
  const cases = page.locator('.cases input')
  for (let i = 0; i < 6; i += 1) {
    await cases.nth(i).fill('0')
  }
  await page.getByRole('button', { name: 'Valider' }).click()
  await expect(page.getByRole('alert')).toContainText('Il vous reste 2 essais')
})

test("non-divulgation de l'existence d'un compte", async ({ request }) => {
  const horodatage = Date.now()
  const emailExistant = `e2e-divulg-${horodatage}@exemple.com`
  const emailInexistant = `e2e-inexistant-${horodatage}@exemple.com`

  // Compte créé directement en base : un envoi préalable déclencherait le garde
  // de renvoi (1 envoi / 60 s / identifiant) et fausserait la comparaison.
  await pool.query(
    'INSERT INTO users (id, name, email, email_verified) VALUES ($1, $2, $3, true)',
    [`e2e-divulg-${horodatage}`, 'Compte E2E', emailExistant],
  )

  const pourExistant = await request.post('/api/auth/email-otp/send-verification-otp', {
    data: { email: emailExistant, type: 'sign-in' },
  })
  const pourInexistant = await request.post('/api/auth/email-otp/send-verification-otp', {
    data: { email: emailInexistant, type: 'sign-in' },
  })

  expect(pourExistant.ok()).toBe(true)
  expect(pourInexistant.ok()).toBe(true)
  expect(pourExistant.status()).toBe(pourInexistant.status())

  const reponseExistant = await pourExistant.text()
  const reponseInexistant = await pourInexistant.text()
  expect(reponseExistant).toBe(reponseInexistant)
  expect(reponseExistant).toContain('"success":true')

  // Les deux envois stockent réellement un code en base.
  expect(await lireDernierCode(emailExistant)).toHaveLength(6)
  expect(await lireDernierCode(emailInexistant)).toHaveLength(6)
})

test('/studio exige une session', async ({ page }) => {
  await page.goto('/studio', { waitUntil: 'commit' })
  await expect(page).toHaveURL(/\/connexion/, { timeout: 60_000 })
})

test('déconnexion puis /studio redirige vers /connexion', async ({ page }) => {
  const email = `e2e-deconnexion-${Date.now()}@exemple.com`
  await seConnecterParEmail(page, email)
  // La déconnexion vit désormais dans « Compte » (S2), plus dans la coque du studio.
  await page.goto('/studio/compte')
  await attendreHydration(page)
  await page.getByRole('button', { name: 'Se déconnecter' }).click()
  await expect(page).toHaveURL(/\/connexion/)
  await page.goto('/studio', { waitUntil: 'commit' })
  await expect(page).toHaveURL(/\/connexion/, { timeout: 60_000 })
})

test('@username et [username] coexistent', async ({ page }) => {
  await page.goto('/@dr-cabrel')
  await expect(page.getByRole('heading', { level: 1, name: 'Dr Cabrel Nguesso' })).toBeVisible()
  await page.goto('/dr-cabrel')
  await expect(page.getByRole('heading', { level: 1, name: /Cardiologue interventionnel/ })).toBeVisible()
})

test.afterAll(async () => {
  await pool.end()
  await fermerAdmin()
})
