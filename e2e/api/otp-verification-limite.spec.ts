import { expect, test } from '@playwright/test'
import { fermerAdmin, libererLimitesOtp } from '../helpers/admin'

// Audit de sécurité du 2026-12-09 : la vérification d'un code de connexion n'avait aucun plafond propre (Better Auth invalide
// un code après 3 essais, mais rien ne bornait le nombre de codes essayés). 10 tentatives par identifiant et par 15 minutes.
const TENTATIVES_AUTORISEES = 10
const CODE_FAUX = '000000'
const HTTP_TROP_DE_REQUETES = 429

test.beforeEach(libererLimitesOtp)
test.afterAll(async () => {
  await libererLimitesOtp()
  await fermerAdmin()
})

test.describe('plafond des tentatives de vérification de code', () => {
  test('la 11e tentative sur une même adresse est refusée en 429, les précédentes ne le sont pas', async ({ request }) => {
    const email = `limite-verif-${Date.now()}@exemple.test`

    for (let i = 1; i <= TENTATIVES_AUTORISEES; i += 1) {
      const reponse = await request.post('/api/auth/sign-in/email-otp', { data: { email, otp: CODE_FAUX } })
      expect(reponse.status(), `tentative ${i}`).not.toBe(HTTP_TROP_DE_REQUETES)
    }
    const refusee = await request.post('/api/auth/sign-in/email-otp', { data: { email, otp: CODE_FAUX } })
    expect(refusee.status()).toBe(HTTP_TROP_DE_REQUETES)
  })

  test('un champ email factice sur la route téléphone ne contourne pas le plafond du numéro', async ({ request }) => {
    const phoneNumber = '+237600000000'

    for (let i = 1; i <= TENTATIVES_AUTORISEES; i += 1) {
      const reponse = await request.post('/api/auth/phone-number/verify', {
        data: { phoneNumber, code: CODE_FAUX, email: `faux-${i}-${Date.now()}@exemple.test` },
      })
      expect(reponse.status(), `tentative ${i}`).not.toBe(HTTP_TROP_DE_REQUETES)
    }
    const refusee = await request.post('/api/auth/phone-number/verify', {
      data: { phoneNumber, code: CODE_FAUX, email: `faux-final-${Date.now()}@exemple.test` },
    })
    expect(refusee.status()).toBe(HTTP_TROP_DE_REQUETES)
  })

  test('les routes de réinitialisation de mot de passe sont fermées (aucun mot de passe dans le produit)', async ({ request }) => {
    for (const chemin of ['/api/auth/email-otp/reset-password', '/api/auth/phone-number/reset-password', '/api/auth/email-otp/request-password-reset']) {
      const reponse = await request.post(chemin, { data: { email: 'x@exemple.test', otp: CODE_FAUX, password: 'aaaaaaaaaaaa' } })
      expect(reponse.status(), chemin).toBe(404)
    }
  })
})
