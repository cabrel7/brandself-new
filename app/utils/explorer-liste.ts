// Explorer v1 : pagination par liens, adresses et textes des listes. Fonctions pures, sans Vue.

import type { ElementFilDTO, EnfantExplorerDTO, FiltresDetectesExplorerDTO, LieuExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_CHEMIN, cheminCategorie, cheminLieu } from '#shared/explorer'
import { racineTerme } from '#shared/explorer-termes'
import { localisationPays } from './explorer-seo'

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

export interface LieuCherche {
  /** « Abidjan », « Cameroun ». */
  libelle: string
  /** « à Abidjan », « au Cameroun » : la suite du titre d'une recherche. */
  formule: string
}

/** Lieu d'une recherche filtrée. Une ville inconnue des lieux ouverts garde son slug lisible : un filtre actif n'est jamais passé sous silence. */
export function lieuCherche(lieux: readonly LieuExplorerDTO[], pays: string | undefined, ville: string | undefined): LieuCherche | null {
  if (ville !== undefined) {
    const libelle = lieux.find((lieu) => lieu.ville === ville && (pays === undefined || lieu.pays.toLowerCase() === pays))?.libelle ?? ville.replaceAll('-', ' ')
    return { libelle, formule: `à ${libelle}` }
  }
  if (pays === undefined) return null
  const libelle = lieux.find((lieu) => lieu.ville === null && lieu.pays.toLowerCase() === pays)?.libelle ?? pays.toUpperCase()
  return { libelle, formule: localisationPays(pays) ?? `: ${libelle}` }
}

/** Lieu reconnu par l'API dans la saisie (« plombier Abidjan ») : une ville ou un pays. */
export function lieuDetecte({ ville, pays }: FiltresDetectesExplorerDTO): LieuCherche | null {
  if (ville) return { libelle: ville.libelle, formule: `à ${ville.libelle}` }
  return pays ? { libelle: pays.libelle, formule: localisationPays(pays.code) ?? `: ${pays.libelle}` } : null
}

/** Guillemets et espaces insécables : « » » ne passe jamais seul à la ligne. */
export function entreGuillemets(texte: string): string {
  return `«\u00a0${texte}\u00a0»`
}

export interface RechercheFaite {
  /** Ce qui est cherché, sans le lieu (`RechercheDTO.terme`) ; vide si la saisie n'est qu'un lieu. */
  terme: string
  lieu: LieuCherche | null
  /** Les résultats ne répondent qu'à une partie des mots (`RechercheDTO.resultatsProches`). */
  proches: boolean
  /** Rien à montrer, ni sur place ni ailleurs. */
  sansResultat: boolean
}

/** « Résultats pour « avocat » à Abidjan », « Résultats proches pour « robe de mariée » », « Aucun résultat pour « massage » ». */
export function titreRecherche({ terme, lieu, proches, sansResultat }: RechercheFaite): string {
  const debut = sansResultat ? 'Aucun résultat pour' : proches ? 'Résultats proches pour' : 'Résultats pour'
  const objet = terme === '' ? 'Professionnels' : `${debut} ${entreGuillemets(terme)}`
  return [objet, lieu?.formule].filter(Boolean).join(' ')
}

/** Domaines proches d'une recherche : jamais celui qui est cherché (au genre et au pluriel près) ni celui qui la filtre déjà. */
export function domainesProches<T extends ElementFilDTO>(categories: readonly T[], terme: string, categorie: string | undefined): T[] {
  const cherche = racineTerme(terme)
  return categories.filter(({ slug, libelle }) => slug !== categorie && racineTerme(libelle) !== cherche)
}
