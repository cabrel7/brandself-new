import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import {
  adresseUnique, creerUtilisateurFrais, definirModeIaFaux, fermerIa, lireTitresServices, MOBILE, nettoyerUtilisateur,
  sansDebordementHorizontal,
} from './helpers/ia'
import type { UtilisateurFrais } from './helpers/ia'
import { fermerConnexions, reinitialiserLimites } from './helpers/session'
import { DELAI_ECRAN_MS, NB_ACCROCHES, NB_SERVICES, OnboardingPage, SANS_DELAI } from './pages/onboarding'

// Étape 3 de l'inscription : la personne MODIFIE le contenu proposé par l'IA (accroche libre, titre et description des
// services, interrupteurs), le reprend après un retour, et la vitrine publiée reflète ses corrections.
// Fournisseur d'IA FAUX (comme e2e/onboarding.spec.ts) : aucun appel réseau externe. PRÉREQUIS : `pnpm dev` avec le worker.
// Données uniques par exécution (suffixe aléatoire, utilisateur frais, adresse unique).

const DELAI_TEST_MS = 300_000
const MESSAGE_TITRE_REQUIS = 'Le titre est requis.'
const MESSAGE_ACCROCHE_REQUISE = 'Écrivez votre accroche.'
const INDEX_ACCROCHE_CHOISIE = 1
const INDEX_SERVICE_MODIFIE = 0
const INDEX_SERVICE_RETIRE = 2

interface Modifications {
  accroche: string
  titre: string
  description: string
  titreRetire: string
}

/** Étape 3 : 2e accroche choisie, accroche réécrite, 1er service modifié, 3e service désactivé. */
async function modifierProposition(op: OnboardingPage): Promise<Modifications> {
  const suffixe = randomUUID().slice(0, 8)
  const accroche = `Votre cœur, ma priorité ${suffixe}`
  const titre = `Bilan cardiaque ${suffixe}`
  const description = `Un bilan complet et expliqué, réf. ${suffixe}.`

  await op.attendreProposition()
  await op.accroches().nth(INDEX_ACCROCHE_CHOISIE).check()
  const choisie = (await op.cartesAccroches().nth(INDEX_ACCROCHE_CHOISIE).innerText()).trim()
  await expect(op.champAccroche()).toHaveValue(choisie)
  await op.champAccroche().fill(accroche)
  await expect(op.champAccroche()).toHaveValue(accroche)

  // Les services sont repliés par défaut.
  await expect(op.services()).toHaveCount(NB_SERVICES)
  await expect(op.boutonService(INDEX_SERVICE_MODIFIE)).toHaveAttribute('aria-expanded', 'false')
  await op.boutonService(INDEX_SERVICE_MODIFIE).click()
  await expect(op.boutonService(INDEX_SERVICE_MODIFIE)).toHaveAttribute('aria-expanded', 'true')
  await op.titreService(INDEX_SERVICE_MODIFIE).fill(titre)
  await op.descriptionService(INDEX_SERVICE_MODIFIE).fill(description)

  await op.boutonService(INDEX_SERVICE_RETIRE).click()
  const titreRetire = await op.titreService(INDEX_SERVICE_RETIRE).inputValue()
  expect(titreRetire, 'le 3e service proposé a un titre').not.toBe('')
  await op.services().nth(INDEX_SERVICE_RETIRE).uncheck()
  await expect(op.services().nth(INDEX_SERVICE_RETIRE)).not.toBeChecked()
  return { accroche, titre, description, titreRetire }
}

test.describe('Inscription : modifier la proposition de l’étape 3 (fournisseur d’IA faux)', () => {
  const utilisateurs: UtilisateurFrais[] = []

  async function nouvelUtilisateur(
    fabrique: { playwright: Parameters<typeof creerUtilisateurFrais>[0], browser: Parameters<typeof creerUtilisateurFrais>[1] },
  ): Promise<UtilisateurFrais> {
    const utilisateur = await creerUtilisateurFrais(fabrique.playwright, fabrique.browser, { viewport: MOBILE })
    utilisateurs.push(utilisateur)
    return utilisateur
  }

  test.beforeEach(async () => {
    test.setTimeout(DELAI_TEST_MS)
    await definirModeIaFaux('normal')
    await reinitialiserLimites('')
  })

  test.afterEach(async () => {
    await definirModeIaFaux('normal')
    for (const utilisateur of utilisateurs.splice(0)) {
      await utilisateur.fermer()
      await nettoyerUtilisateur(utilisateur.session.userId)
    }
  })

  test.afterAll(async () => {
    await fermerIa()
    await fermerConnexions()
  })

  test('les corrections de l’étape 3 sont publiées : accroche réécrite et service modifié visibles, service désactivé absent', async ({ playwright, browser }) => {
    const { page, session } = await nouvelUtilisateur({ playwright, browser })
    const op = new OnboardingPage(page)
    const username = adresseUnique('s8mod')

    await op.ouvrir()
    await op.passerIdentite(SANS_DELAI)
    await op.passerPhoto()
    const modifications = await modifierProposition(op)

    await op.continuer().click()
    await op.attendreEtape(4)
    await op.saisirAdresse(username, SANS_DELAI)
    await reinitialiserLimites('')
    await op.publier().click()
    await expect(op.enLigne()).toBeVisible({ timeout: DELAI_ECRAN_MS })

    // Base : le service modifié existe, le service désactivé n'a pas été créé.
    const titres = await lireTitresServices(session.userId)
    expect(titres).toHaveLength(NB_SERVICES - 1)
    expect(titres).toContain(modifications.titre)
    expect(titres).not.toContain(modifications.titreRetire)

    // Page publique : accroche réécrite et titre modifié, jamais le service désactivé.
    const reponse = await page.goto(`/${username}`)
    expect(reponse?.status()).toBe(200)
    await expect(page.getByText(modifications.accroche, { exact: true }).first()).toBeVisible()
    await expect(page.getByText(modifications.titre, { exact: true }).first()).toBeVisible()
    await expect(page.getByText(modifications.titreRetire, { exact: true })).toHaveCount(0)
  })

  test('reprise : après « Continuer » puis « Retour », et après un rechargement, les champs montrent les corrections et non la proposition d’origine', async ({ playwright, browser }) => {
    const { page } = await nouvelUtilisateur({ playwright, browser })
    const op = new OnboardingPage(page)

    await op.ouvrir()
    await op.passerIdentite(SANS_DELAI)
    await op.passerPhoto()
    await op.attendreProposition()
    const propositions = await op.cartesAccroches().allInnerTexts()
    expect(propositions).toHaveLength(NB_ACCROCHES)
    const modifications = await modifierProposition(op)

    await op.continuer().click()
    await op.attendreEtape(4)
    await op.retour().click()
    await op.attendreEtape(3)

    async function verifierCorrections(): Promise<void> {
      await op.attendreProposition()
      await expect(op.champAccroche()).toHaveValue(modifications.accroche)
      // L'accroche écrite n'est plus l'une des propositions : aucune n'est cochée.
      for (let index = 0; index < NB_ACCROCHES; index++) await expect(op.accroches().nth(index)).not.toBeChecked()
      await expect(op.boutonService(INDEX_SERVICE_MODIFIE)).toContainText(modifications.titre)
      await op.boutonService(INDEX_SERVICE_MODIFIE).click()
      await expect(op.titreService(INDEX_SERVICE_MODIFIE)).toHaveValue(modifications.titre)
      await expect(op.descriptionService(INDEX_SERVICE_MODIFIE)).toHaveValue(modifications.description)
      await expect(op.services().nth(INDEX_SERVICE_RETIRE)).not.toBeChecked()
      await expect(op.services().nth(INDEX_SERVICE_MODIFIE)).toBeChecked()
    }

    await verifierCorrections()
    // Les trois propositions restent listées (boutons radio) : c'est la VALEUR du champ qui ne doit plus être celle de l'origine.
    expect(await op.champAccroche().inputValue()).not.toBe((propositions[INDEX_ACCROCHE_CHOISIE] ?? '').trim())

    // Rechargement de la page à l'étape 3 : le brouillon enregistré réalimente les champs.
    await page.reload()
    await op.attendreEtape(3)
    await verifierCorrections()
  })

  test('un service actif sans titre : un seul message d’erreur à la fois, le focus va sur le champ à corriger, l’étape ne change pas', async ({ playwright, browser }) => {
    const { page } = await nouvelUtilisateur({ playwright, browser })
    const op = new OnboardingPage(page)

    await op.ouvrir()
    await op.passerIdentite(SANS_DELAI)
    await op.passerPhoto()
    await op.attendreProposition()

    await op.boutonService(INDEX_SERVICE_MODIFIE).click()
    await op.titreService(INDEX_SERVICE_MODIFIE).fill('')
    await op.champAccroche().fill('')

    // Deux champs invalides : seul le premier de l'écran (l'accroche) affiche son message.
    await op.continuer().click()
    await expect(page.getByText(MESSAGE_ACCROCHE_REQUISE, { exact: true })).toHaveCount(1)
    await expect(page.getByText(MESSAGE_TITRE_REQUIS, { exact: true })).toHaveCount(0)
    await expect(op.champAccroche()).toBeFocused()
    await expect(page).toHaveURL(/[?&]etape=3(&|$)/)

    // L'accroche corrigée, c'est le titre du service qui prend la place du message et le focus.
    await op.champAccroche().fill('Une accroche corrigée')
    await op.continuer().click()
    await expect(page.getByText(MESSAGE_TITRE_REQUIS, { exact: true })).toHaveCount(1)
    await expect(page.getByText(MESSAGE_ACCROCHE_REQUISE, { exact: true })).toHaveCount(0)
    await expect(op.titreService(INDEX_SERVICE_MODIFIE)).toBeFocused()
    await expect(op.titreService(INDEX_SERVICE_MODIFIE)).toHaveAttribute('aria-invalid', 'true')
    await expect(page).toHaveURL(/[?&]etape=3(&|$)/)

    // Un service désactivé peut rester sans titre : la personne n'est pas bloquée.
    await op.services().nth(INDEX_SERVICE_MODIFIE).uncheck()
    await op.continuer().click()
    await op.attendreEtape(4)
  })

  test('mobile 390 px : aucun défilement horizontal à l’étape 3, services repliés puis dépliés', async ({ playwright, browser }) => {
    const { page } = await nouvelUtilisateur({ playwright, browser })
    const op = new OnboardingPage(page)

    await op.ouvrir()
    await op.passerIdentite(SANS_DELAI)
    await op.passerPhoto()
    await op.attendreProposition()
    expect(page.viewportSize()?.width).toBe(MOBILE.width)
    await sansDebordementHorizontal(page, MOBILE.width)

    for (let index = 0; index < NB_SERVICES; index++) await op.boutonService(index).click()
    await expect(op.titreService(NB_SERVICES - 1)).toBeVisible()
    await sansDebordementHorizontal(page, MOBILE.width)
  })
})
