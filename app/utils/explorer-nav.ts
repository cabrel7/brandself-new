// Navigation d'Explorer (barre du haut et barre d'onglets du bas) : une seule liste, deux présentations.
import { EXPLORER_CHEMIN } from '#shared/explorer'
import { normaliserChemin } from '#shared/seo'

export interface EntreeNavExplorer {
  /** Libellé complet (barre du haut). */
  libelle: string
  /** Libellé court (barre d'onglets, 390 px). */
  court: string
  to: string
  icone: string
  /** Préfixe de chemin qui rend l'entrée active (`exact` : le chemin doit être identique). */
  prefixe: string
  exact: boolean
}

export const ANCRE_BESOINS = 'besoins'
/** Ancre de la rangée « Tous les domaines » de l'accueil. La navigation mène à la page `CHEMIN_DOMAINES`. */
export const ANCRE_DOMAINES = 'domaines'
export const CHEMIN_STUDIO = '/studio'
export const CHEMIN_CONNEXION = '/connexion'
export const CHEMIN_CREER_VITRINE = '/connexion'
export const CHEMIN_PROFESSIONNELS = `${EXPLORER_CHEMIN}/professionnels`
export const CHEMIN_SERVICES = `${EXPLORER_CHEMIN}/services`
export const CHEMIN_DOMAINES = `${EXPLORER_CHEMIN}/categories`

export const NAV_EXPLORER: readonly EntreeNavExplorer[] = [
  { libelle: 'Explorer', court: 'Explorer', to: EXPLORER_CHEMIN, icone: 'i-ph-compass', prefixe: EXPLORER_CHEMIN, exact: true },
  { libelle: 'Professionnels', court: 'Professionnels', to: CHEMIN_PROFESSIONNELS, icone: 'i-ph-users-three', prefixe: CHEMIN_PROFESSIONNELS, exact: false },
  { libelle: 'Services', court: 'Services', to: CHEMIN_SERVICES, icone: 'i-ph-briefcase', prefixe: CHEMIN_SERVICES, exact: false },
  { libelle: 'Domaines', court: 'Domaines', to: CHEMIN_DOMAINES, icone: 'i-ph-squares-four', prefixe: CHEMIN_DOMAINES, exact: false },
]

/** La barre finale ne compte pas : `/explorer/` (redirection de développement, lien copié) est la même page que `/explorer`. */
export function entreeActive(entree: EntreeNavExplorer, chemin: string): boolean {
  const propre = normaliserChemin(chemin)
  return propre === entree.prefixe || (!entree.exact && propre.startsWith(`${entree.prefixe}/`))
}
