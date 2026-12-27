// Explorer, page Services : adresses, choix de la phrase et composition de la vue d'ensemble. Fonctions pures, sans Vue.
import type { CarteServiceExplorerDTO, EnfantExplorerDTO, FacettesServicesExplorerDTO, RayonServicesExplorerDTO } from '#shared/dto/explorer'
import { TRANCHES_BUDGET } from './explorer-budget'
import type { CleTranche } from './explorer-budget'
import { choixDepuisFacettes, cleDeVitrine, listesDomaineEtLieu } from './explorer-filtres'
import type { ChoixListe, FiltresListeExplorer, ListePhrase } from './explorer-filtres'
import { hrefPageExplorer } from './explorer-liste'
import { CHEMIN_SERVICES } from './explorer-nav'

export interface FiltresServices extends FiltresListeExplorer {
  tranche?: CleTranche
}

/** `?vue=tout` : tous les services en planche, sans filtre (la page nue est la vue d'ensemble). */
export const VUE_TOUT = 'tout'

export function estFiltre(filtres: FiltresServices): boolean {
  return filtres.domaine !== undefined || filtres.lieu !== undefined || filtres.tranche !== undefined
}

export function hrefServicesFiltres(filtres: FiltresServices, page = 1): string {
  return hrefPageExplorer(CHEMIN_SERVICES, { domaine: filtres.domaine, lieu: filtres.lieu, tranche: filtres.tranche }, page)
}

/** Planche des services : avec filtres, ou de tous les services. */
export function hrefPlancheServices(filtres: FiltresServices, page = 1): string {
  return estFiltre(filtres) ? hrefServicesFiltres(filtres, page) : hrefPageExplorer(CHEMIN_SERVICES, { vue: VUE_TOUT }, page)
}

/**
 * Listes de la phrase. Le budget n'est proposé que s'il mène quelque part : les tranches sont en francs, un pays en euros les a toutes à 0. Un budget
 * déjà choisi reste visible, pour pouvoir le changer.
 */
export function listesServices(facettes: FacettesServicesExplorerDTO, filtres: FiltresServices): ListePhrase[] {
  const tranches = TRANCHES_BUDGET.map(({ cle, titre }) => ({ valeur: cle, libelle: titre, nombre: facettes.tranches.find((t) => t.cle === cle)?.nombre ?? 0 }))
  const choix: ChoixListe = choixDepuisFacettes(facettes)
  const listes = listesDomaineEtLieu(choix, filtres)
  if (filtres.tranche === undefined && tranches.every(({ nombre }) => nombre === 0)) return listes
  return [...listes, { nom: 'tranche', label: 'Budget, en XAF ou XOF', defaut: 'tous les budgets', actuel: filtres.tranche, options: tranches }]
}

/** Quatre mises en page, une par rayon montré. */
export const FORMES_RAYON = ['diptyque', 'pellicule', 'affiche', 'diptyque-inverse'] as const
export type FormeRayon = (typeof FORMES_RAYON)[number]

export interface CouvertureServices {
  /** Service du jour ; `null` si aucun n'est illustré. */
  une: CarteServiceExplorerDTO | null
  /** Rayons du jour, au plus un par mise en page. */
  rayons: RayonServicesExplorerDTO[]
  gratuits: CarteServiceExplorerDTO[]
  /** Domaines sans rayon aujourd'hui, avec leur nombre de services (0 compris). */
  autres: EnfantExplorerDTO[]
}

const MS_PAR_JOUR = 86_400_000

/** La liste, commencée à la place du jour : chaque élément passe premier à son tour. */
function tourner<T>(elements: readonly T[], jour: number): T[] {
  const debut = elements.length === 0 ? 0 : jour % elements.length
  return [...elements.slice(debut), ...elements.slice(0, debut)]
}

/**
 * Vue d'ensemble du jour : un service en ouverture, quatre domaines, les services gratuits, puis les autres domaines par leur nom. Rotation quotidienne,
 * aucun classement. Un même service n'y figure qu'une fois ; le domaine de l'ouverture n'a pas de rayon en plus s'il y en a assez d'autres.
 */
export function composerCouverture(
  { rayons, gratuits, domaines }: { rayons: readonly RayonServicesExplorerDTO[], gratuits: readonly CarteServiceExplorerDTO[], domaines: readonly EnfantExplorerDTO[] },
  jour: Date,
): CouvertureServices {
  const rang = Math.floor(jour.getTime() / MS_PAR_JOUR)
  const pris = new Set(gratuits.map(cleDeVitrine))
  const disponibles = rayons.map((rayon) => ({ ...rayon, services: rayon.services.filter((service) => !pris.has(cleDeVitrine(service))) }))
  const ouverture = tourner(disponibles.filter(({ services }) => services.some(({ image }) => image !== null)), rang)[0]
  const une = ouverture?.services.find(({ image }) => image !== null) ?? null
  const garnis = disponibles
    .map((rayon) => ({ ...rayon, services: rayon.services.filter((service) => service !== une) }))
    .filter(({ services }) => services.length > 0)
  // Le pas (nombre de rayons montrés) renouvelle toute la page chaque jour, au lieu de la décaler d'un seul domaine.
  const tour = tourner(garnis, rang * FORMES_RAYON.length)
  const choisis = [...tour.filter(({ slug }) => slug !== ouverture?.slug), ...tour.filter(({ slug }) => slug === ouverture?.slug)].slice(0, FORMES_RAYON.length)
  return { une, rayons: choisis, gratuits: [...gratuits], autres: domaines.filter(({ slug }) => !choisis.some((rayon) => rayon.slug === slug)) }
}
