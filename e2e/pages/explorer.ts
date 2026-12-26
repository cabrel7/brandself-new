import type { Page } from '@playwright/test'
import { espacesNormaux } from '../helpers/explorer'

/** Page Object des pages publiques d'Explorer (accueil, professionnels, services, catégories, lieux, recherche). */
export class ExplorerPage {
  constructor(private readonly page: Page, private readonly jeton: string) {}

  goto(chemin: string) {
    return this.page.goto(chemin)
  }

  /** Usernames semés (`e2e-xp-<jeton>-<cle>`) dont la vitrine a un lien `<a href="/username">` dans la page, sans doublon, triés par ordre d'apparition. */
  async vitrinesVisibles(): Promise<string[]> {
    const hrefs = await this.page.locator('main a[href^="/e2e-xp-"]').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href') ?? ''))
    const motif = new RegExp(`^/(e2e-xp-${this.jeton}-[a-z0-9]+)$`)
    const noms: string[] = []
    for (const href of hrefs) {
      const nom = motif.exec(href)?.[1]
      if (nom && !noms.includes(nom)) noms.push(nom)
    }
    return noms
  }

  /**
   * Usernames semés dont la page porte N'IMPORTE QUEL lien (`/username`, `/username/services/slug`, `/username/realisations/slug`…),
   * sans doublon, dans l'ordre. Sert à l'accueil, qui lie les vitrines par leurs services et leurs réalisations, pas par un portrait.
   */
  async vitrinesLiees(): Promise<string[]> {
    const hrefs = await this.page.locator('main a[href^="/e2e-xp-"]').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href') ?? ''))
    const motif = new RegExp(`^/(e2e-xp-${this.jeton}-[a-z0-9]+)(?:/|$)`)
    const noms: string[] = []
    for (const href of hrefs) {
      const nom = motif.exec(href)?.[1]
      if (nom && !noms.includes(nom)) noms.push(nom)
    }
    return noms
  }

  /**
   * Liste complète de la page Services : « Tout le catalogue » sur la page sans filtre (la couverture au-dessus en montre une sélection), la page
   * entière quand un filtre est actif.
   */
  private async listeServices() {
    const catalogue = this.page.locator('main #catalogue')
    return (await catalogue.count()) > 0 ? catalogue : this.page.locator('main')
  }

  /** Titres des tranches de prix du catalogue, dans l'ordre, espaces normalisés. */
  async titresTranches(): Promise<string[]> {
    const textes = await this.page.locator('main #catalogue h3[id^="tranche-"]').allTextContents()
    return textes.map((texte) => espacesNormaux(texte))
  }

  /** Chemins `/username/services/slug` des services semés listés dans la page, sans doublon, dans l'ordre. */
  async servicesVisibles(): Promise<string[]> {
    const hrefs = await (await this.listeServices()).locator('a[href^="/e2e-xp-"]').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href') ?? ''))
    const motif = new RegExp(`^/e2e-xp-${this.jeton}-[a-z0-9]+/services/[a-z0-9-]+$`)
    return [...new Set(hrefs.filter((href) => motif.test(href)))]
  }

  /** Titres (h2) des groupes de la liste, espaces normalisés. Les titres ne portent plus de numéro d'ordre : ne rien retirer en tête (« 25 000 à 100 000 » commence par deux chiffres). */
  async titresGroupes(): Promise<string[]> {
    const textes = await this.page.locator('main').getByRole('heading', { level: 2 }).allTextContents()
    return textes.map((texte) => espacesNormaux(texte))
  }

  /** Carte d'un service (`article`) retrouvée par son titre dans « Tout le catalogue ». */
  ligneService(titre: string) {
    return this.page.locator('main #catalogue article').filter({ hasText: titre })
  }

  /** Fiches portrait (`article`) des professionnels listées dans la page. */
  fichesProfessionnels() {
    return this.page.locator('main article')
  }

  /** La fiche portrait (`article`) qui porte le lien vers la vitrine `/username`. */
  ficheDe(username: string) {
    return this.fichesProfessionnels().filter({ has: this.page.locator(`a[href="/${username}"]`) })
  }
}
