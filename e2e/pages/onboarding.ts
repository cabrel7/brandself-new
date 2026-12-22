import { expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { makePng } from '../../tests/support/images'
import type { OnboardingEtape } from '../../shared/onboarding'
import { ouvrirStudio } from '../helpers/hydratation'
import { IDENTITE_TEST } from '../helpers/ia'

export const DELAI_ECRAN_MS = 90_000
export const DELAI_PROPOSITION_MS = 70_000
/** Saisie sans délai entre les touches. */
export const SANS_DELAI = 0
export const NB_ACCROCHES = 3
export const NB_SERVICES = 3
export const MESSAGE_ADRESSE_LIBRE = 'Cette adresse est disponible'

/** Titres `h1` des écrans (app/utils/onboarding.ts) : valeurs attendues, écrites ici comme oracle. */
export const TITRES_ECRAN: Record<OnboardingEtape, string> = {
  1: 'Qui êtes-vous ?',
  2: 'Votre photo',
  3: 'Voici notre proposition',
  4: 'Choisissez votre adresse',
}

export function etiquette(nom: string): RegExp {
  return new RegExp(`^${nom}(\\s*\\*)?$`)
}

/** Les boutons principaux ne portent plus `disabled` mais `aria-disabled="true"` quand l'étape n'est pas prête. */
export async function attendreInactif(bouton: Locator): Promise<void> {
  await expect(bouton).toHaveAttribute('aria-disabled', 'true')
}

export async function attendreActif(bouton: Locator): Promise<void> {
  await expect(bouton).not.toHaveAttribute('aria-disabled', 'true')
}

/** Écran d'inscription guidée (/onboarding) : un seul objet pour les quatre étapes. */
export class OnboardingPage {
  constructor(readonly page: Page) {}

  titre(): Locator { return this.page.getByRole('heading', { level: 1 }) }
  progression(): Locator { return this.page.getByRole('progressbar', { name: 'Progression de votre inscription' }) }
  principal(): Locator { return this.page.getByRole('main') }
  continuer(): Locator { return this.page.getByRole('button', { name: 'Continuer', exact: true }) }
  publier(): Locator { return this.page.getByRole('button', { name: 'Publier ma vitrine', exact: true }) }
  retour(): Locator { return this.page.getByRole('button', { name: 'Retour', exact: true }) }
  champ(nom: string): Locator { return this.page.getByLabel(etiquette(nom)) }
  arche(): Locator { return this.page.getByRole('button', { name: 'Ajouter une photo' }) }
  /** Les 3 accroches proposées (boutons radio). */
  accroches(): Locator { return this.page.getByRole('group', { name: 'Nos propositions d’accroche' }).getByRole('radio') }
  cartesAccroches(): Locator { return this.page.getByRole('group', { name: 'Nos propositions d’accroche' }).locator('label') }
  /** Le champ de texte libre « Votre accroche », pré-rempli par la proposition choisie. */
  champAccroche(): Locator { return this.page.getByRole('textbox', { name: 'Votre accroche' }) }
  presentation(): Locator { return this.page.getByLabel('Votre présentation') }
  private regionServices(): Locator { return this.page.getByRole('region', { name: 'Services proposés' }) }
  /** Les interrupteurs des services (le nom change avec le titre : on les désigne par leur position). */
  services(): Locator { return this.regionServices().getByRole('switch') }
  ligneService(index: number): Locator { return this.regionServices().getByRole('listitem').nth(index) }
  /** Bouton qui déplie ou replie un service (l'interrupteur est un `switch`, pas un `button`). */
  boutonService(index: number): Locator { return this.ligneService(index).getByRole('button') }
  titreService(index: number): Locator { return this.ligneService(index).getByLabel('Titre', { exact: true }) }
  descriptionService(index: number): Locator { return this.ligneService(index).getByLabel('Description (facultative)') }
  adresse(): Locator { return this.page.getByLabel('Votre adresse') }
  enLigne(): Locator { return this.page.getByRole('heading', { level: 1, name: 'C’est en ligne.' }) }

  async ouvrir(chemin = '/onboarding'): Promise<void> {
    await ouvrirStudio(this.page, chemin)
  }

  async attendreEtape(etape: OnboardingEtape): Promise<void> {
    await expect(this.titre()).toHaveText(TITRES_ECRAN[etape], { timeout: DELAI_ECRAN_MS })
    await expect(this.progression()).toHaveAttribute('aria-valuenow', String(etape))
    await expect(this.page).toHaveURL(new RegExp(`[?&]etape=${etape}(&|$)`))
  }

  async saisir(champ: Locator, valeur: string, delai: number): Promise<void> {
    await champ.fill('')
    if (delai === SANS_DELAI) {
      await champ.fill(valeur)
      return
    }
    await champ.focus()
    await champ.pressSequentially(valeur, { delay: delai })
  }

  async remplirIdentite(delai: number, metier: string = IDENTITE_TEST.metier): Promise<void> {
    await this.page.getByRole('combobox', { name: 'Titre', exact: true }).click()
    await this.page.getByRole('option', { name: IDENTITE_TEST.titre, exact: true }).click()
    await this.saisir(this.champ('Prénom'), IDENTITE_TEST.prenom, delai)
    await this.saisir(this.champ('Nom'), IDENTITE_TEST.nom, delai)
    await this.saisir(this.champ('Métier'), metier, delai)
    await this.saisir(this.champ('Ville'), IDENTITE_TEST.ville, delai)
  }

  async passerIdentite(delai: number, metier?: string): Promise<void> {
    await this.attendreEtape(1)
    await this.remplirIdentite(delai, metier)
    await this.continuer().click()
    await this.attendreEtape(2)
  }

  async choisirFichier(nom: string, mimeType: string, buffer: Buffer): Promise<void> {
    const [selecteur] = await Promise.all([
      this.page.waitForEvent('filechooser'),
      this.arche().click(),
    ])
    await selecteur.setFiles({ name: nom, mimeType, buffer })
  }

  async passerPhoto(): Promise<void> {
    await this.choisirFichier('portrait.png', 'image/png', await makePng(800, 600))
    await expect(this.page.getByRole('img', { name: 'Aperçu de votre photo' })).toBeVisible()
    await this.continuer().click()
    await this.attendreEtape(3)
  }

  async attendreProposition(): Promise<void> {
    await expect(this.accroches()).toHaveCount(NB_ACCROCHES, { timeout: DELAI_PROPOSITION_MS })
  }

  async passerProposition(): Promise<void> {
    await this.attendreProposition()
    await this.continuer().click()
    await this.attendreEtape(4)
  }

  async saisirAdresse(username: string, delai: number): Promise<void> {
    await this.saisir(this.adresse(), username, delai)
    await expect(this.page.getByText(MESSAGE_ADRESSE_LIBRE)).toBeVisible()
    await attendreActif(this.publier())
  }

  async texteMain(): Promise<string> {
    return this.principal().innerText()
  }
}
