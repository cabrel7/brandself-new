// Explorer v1 : pagination par liens, adresses et textes des listes. Fonctions pures, sans Vue.

import type { ElementFilDTO, EnfantExplorerDTO, LieuExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_CHEMIN, cheminCategorie, cheminLieu } from '#shared/explorer'

/** Pages voisines de la page courante proposées en liens. */
const PAGES_VOISINES = 2

export interface LienPageExplorer {
  numero: number
  href: string
  courante: boolean
}

export interface PaginationExplorer {
  page: number
  pages: number
  precedent: string | null
  suivant: string | null
  liens: LienPageExplorer[]
}

export type ParamsExplorer = Readonly<Record<string, string | undefined>>

/** `/chemin?a=b&page=2` ; la page 1 n'a pas de paramètre `page` (une seule adresse par page). */
export function hrefPageExplorer(chemin: string, params: ParamsExplorer, page: number): string {
  const recherche = new URLSearchParams()
  for (const [cle, valeur] of Object.entries(params)) {
    if (valeur !== undefined && valeur !== '') recherche.set(cle, valeur)
  }
  if (page > 1) recherche.set('page', String(page))
  const texte = recherche.toString()
  return texte === '' ? chemin : `${chemin}?${texte}`
}

/** `null` quand il n'y a qu'une page : aucun lien à afficher. */
export function construirePaginationExplorer(params: {
  chemin: string
  params?: ParamsExplorer
  page: number
  pages: number
}): PaginationExplorer | null {
  if (params.pages <= 1) return null
  const filtres = params.params ?? {}
  const debut = Math.max(1, params.page - PAGES_VOISINES)
  const fin = Math.min(params.pages, params.page + PAGES_VOISINES)
  const liens: LienPageExplorer[] = []
  for (let numero = debut; numero <= fin; numero += 1) {
    liens.push({ numero, href: hrefPageExplorer(params.chemin, filtres, numero), courante: numero === params.page })
  }
  return {
    page: params.page,
    pages: params.pages,
    precedent: params.page > 1 ? hrefPageExplorer(params.chemin, filtres, params.page - 1) : null,
    suivant: params.page < params.pages ? hrefPageExplorer(params.chemin, filtres, params.page + 1) : null,
    liens,
  }
}

export interface EntreeListeExplorer {
  libelle: string
  href: string
  nombre?: number
}

/** Catégories ou sous-catégories (avec nombre) ; sans nombre : suggestions d'une recherche. */
export function entreesCategories(elements: readonly (ElementFilDTO & { nombre?: number })[]): EntreeListeExplorer[] {
  return elements.map(({ slug, libelle, nombre }) => ({ libelle, href: cheminCategorie(slug), nombre }))
}

/** Sous-niveaux d'une page de lieu : les villes d'un pays. */
export function entreesVilles(pays: string, enfants: readonly EnfantExplorerDTO[]): EntreeListeExplorer[] {
  return enfants.map(({ slug, libelle, nombre }) => ({ libelle, href: cheminLieu(pays, slug), nombre }))
}

/** Lieux de l'accueil : un pays (`ville` nul) ou une ville. */
export function entreesLieux(lieux: readonly LieuExplorerDTO[]): EntreeListeExplorer[] {
  return lieux.map(({ pays, ville, slug, libelle, nombre }) => ({
    libelle,
    href: ville === null ? cheminLieu(pays) : cheminLieu(pays, slug),
    nombre,
  }))
}

export interface EntreeLieuRecherche {
  /** Valeur envoyée par le formulaire (code pays en minuscules, comme dans l'adresse d'une page de pays). */
  valeur: string
  libelle: string
}

/** Pays proposés par le sélecteur de lieu de la recherche : les pays de l'accueil (pas les villes). */
export function paysPourRecherche(lieux: readonly LieuExplorerDTO[]): EntreeLieuRecherche[] {
  return lieux.filter((lieu) => lieu.ville === null).map((lieu) => ({ valeur: lieu.pays.toLowerCase(), libelle: lieu.libelle }))
}

/** Adresse de la recherche, avec ses paramètres. */
export function hrefRecherche(params: ParamsExplorer, page = 1): string {
  return hrefPageExplorer(`${EXPLORER_CHEMIN}/recherche`, params, page)
}
