// Navigation d'Explorer (barre du haut et barre d'onglets du bas) : une seule liste, deux présentations.
import { EXPLORER_CHEMIN } from '#shared/explorer'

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
/** Ancre de la rangée « Tous les domaines » : toujours présente quand l'API en donne, cible stable de « Catégories ». */
export const ANCRE_DOMAINES = 'domaines'
export const CHEMIN_STUDIO = '/studio'
export const CHEMIN_CONNEXION = '/connexion'
export const CHEMIN_CREER_VITRINE = '/connexion'
export const CHEMIN_PROFESSIONNELS = `${EXPLORER_CHEMIN}/professionnels`
export const CHEMIN_SERVICES = `${EXPLORER_CHEMIN}/services`

export const NAV_EXPLORER: readonly EntreeNavExplorer[] = [
  { libelle: 'Explorer', court: 'Explorer', to: EXPLORER_CHEMIN, icone: 'i-ph-compass', prefixe: EXPLORER_CHEMIN, exact: true },
  { libelle: 'Professionnels', court: 'Pro', to: CHEMIN_PROFESSIONNELS, icone: 'i-ph-users-three', prefixe: CHEMIN_PROFESSIONNELS, exact: false },
  { libelle: 'Services', court: 'Services', to: CHEMIN_SERVICES, icone: 'i-ph-briefcase', prefixe: CHEMIN_SERVICES, exact: false },
  { libelle: 'Catégories', court: 'Catégories', to: `${EXPLORER_CHEMIN}#${ANCRE_DOMAINES}`, icone: 'i-ph-squares-four', prefixe: `${EXPLORER_CHEMIN}/categories`, exact: false },
]

export function entreeActive(entree: EntreeNavExplorer, chemin: string): boolean {
  return entree.exact ? chemin === entree.prefixe : chemin === entree.prefixe || chemin.startsWith(`${entree.prefixe}/`)
}
