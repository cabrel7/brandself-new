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

  /** Chemins `/username/services/slug` des services semés listés dans la page, sans doublon, dans l'ordre. */
  async servicesVisibles(): Promise<string[]> {
    const hrefs = await this.page.locator('main a[href^="/e2e-xp-"]').evaluateAll((liens) => liens.map((lien) => lien.getAttribute('href') ?? ''))
    const motif = new RegExp(`^/e2e-xp-${this.jeton}-[a-z0-9]+/services/[a-z0-9-]+$`)
    return [...new Set(hrefs.filter((href) => motif.test(href)))]
  }

  /** Titres (h2) des groupes de la liste, espaces normalisés, numéro d'ordre retiré. */
  async titresGroupes(): Promise<string[]> {
    const textes = await this.page.locator('main').getByRole('heading', { level: 2 }).allTextContents()
    return textes.map((texte) => espacesNormaux(texte).replace(/^\d{2}\s*/, ''))
  }

  /** Ligne d'un service (la liste est un tableau Service / Inclus / Délai / Prix) retrouvée par son titre. */
  ligneService(titre: string) {
    return this.page.locator('main li').filter({ hasText: titre })
  }
}
