// Accueil d'Explorer (hub) : liens et libellés dérivés des données de l'API. Fonctions pures, sans Vue.
import { ACCUEIL_RANGEE_MIN } from '#shared/dto/explorer'
import type { BesoinExplorerDTO, CarteServiceExplorerDTO, CarteVitrineDTO, LieuExplorerDTO, MiniServiceExplorerDTO, SelectionExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_CHEMIN, cheminCategorie, cheminLieu } from '#shared/explorer'
import { EXPLORER_BESOINS_DOSSIER_VISUELS } from '#shared/explorer-besoins'
import { libelleSansPrix, prixAffiche } from './explorer-budget'

/** Dimensions déclarées des tuiles de besoin (ratio 3:4 ; le fichier est recadré par `object-cover`). */
export const TUILE_BESOIN = { largeur: 640, hauteur: 853 } as const

/** Une tuile mène au domaine principal du besoin ; sans domaine, à une recherche sur son libellé. */
export function hrefBesoin(besoin: Pick<BesoinExplorerDTO, 'domaineSlug' | 'libelle'>): string {
  return besoin.domaineSlug === null ? hrefRechercheTerme(besoin.libelle) : cheminCategorie(besoin.domaineSlug)
}

export function urlVisuelBesoin(visuel: string): string {
  return `${EXPLORER_BESOINS_DOSSIER_VISUELS}/${visuel}.webp`
}

/** Une sélection mène à la page de son premier métier (les autres métiers sont des liens à part). */
export function hrefSelection(selection: Pick<SelectionExplorerDTO, 'metiers' | 'titre'>): string {
  const premier = selection.metiers[0]
  return premier ? cheminCategorie(premier.slug) : hrefRechercheTerme(selection.titre)
}

/** Prix en une ligne de texte : « dès 45 000 XAF », « Gratuit », « Sur devis ». */
export function libellePrix(service: Pick<MiniServiceExplorerDTO | CarteServiceExplorerDTO, 'tarif' | 'prixMontant' | 'prixDevise'>): string {
  const prix = prixAffiche(service)
  if (prix === null) return libelleSansPrix(service.tarif)
  return `dès ${prix.nombre}${prix.devise ? ` ${prix.devise}` : ''}`
}

/** Adresse d'exemple montrée dans la bande d'appel aux professionnels. */
export const CHEMIN_EXEMPLE_VITRINE = 'votre-nom'

/** Recherche d'un terme (besoin sans domaine, sélection sans métier) : la recherche a un état vide soigné. */
export function hrefRechercheTerme(terme: string): string {
  return `${EXPLORER_CHEMIN}/recherche?${new URLSearchParams({ q: terme }).toString()}`
}

/** Une sélection est un parcours à plusieurs métiers : une seule ne fait pas une rangée. */
export const SELECTIONS_MIN = 2

export interface EffectifsAccueil {
  besoins: number
  realisations: number
  services: number
  /** Pays ouverts et villes, 0 vitrine compris : la rubrique « Près de chez vous » vit dès qu'il y en a un. */
  lieux: number
  selections: number
}

export interface RangeesAccueil {
  besoins: boolean
  realisations: boolean
  services: boolean
  villes: boolean
  selections: boolean
}

/** Quelles rangées de l'accueil s'affichent : en dessous du seuil, une rangée paraît vide et l'accueil est plus net sans elle. */
export function rangeesAccueil(effectifs: EffectifsAccueil): RangeesAccueil {
  return {
    besoins: effectifs.besoins >= ACCUEIL_RANGEE_MIN,
    realisations: effectifs.realisations >= ACCUEIL_RANGEE_MIN,
    services: effectifs.services >= ACCUEIL_RANGEE_MIN,
    villes: effectifs.lieux > 0,
    selections: effectifs.selections >= SELECTIONS_MIN,
  }
}

export interface VilleAccueil {
  cle: string
  nom: string
  href: string
  nombre: number
}

export interface PaysAccueil extends VilleAccueil {
  villes: VilleAccueil[]
}

export interface VillesAccueil {
  /** Les villes les plus fournies, en grand (jamais une ville sans vitrine). */
  grandes: VilleAccueil[]
  /** Tous les pays ouverts, chacun avec TOUTES ses villes (liste repliable). */
  pays: PaysAccueil[]
}

export const VILLES_EN_GRAND_MAX = 6

function entreeLieu(lieu: LieuExplorerDTO): VilleAccueil {
  return { cle: `${lieu.pays}-${lieu.slug}`, nom: lieu.libelle, href: lieu.ville === null ? cheminLieu(lieu.pays) : cheminLieu(lieu.pays, lieu.slug), nombre: lieu.nombre }
}

/** « Près de chez vous » : l'API donne les lieux du plus fourni au moins fourni ; on garde cet ordre. */
export function composerVilles(lieux: readonly LieuExplorerDTO[]): VillesAccueil {
  return {
    grandes: lieux.filter((lieu) => lieu.ville !== null && lieu.nombre > 0).slice(0, VILLES_EN_GRAND_MAX).map(entreeLieu),
    pays: lieux.filter((lieu) => lieu.ville === null).map((pays) => ({
      ...entreeLieu(pays),
      villes: lieux.filter((lieu) => lieu.ville !== null && lieu.pays === pays.pays).map(entreeLieu),
    })),
  }
}

export interface RechercheFrequente {
  libelle: string
  href: string
}

export const RECHERCHES_FREQUENTES_MAX = 3

/**
 * Recherches proposées sous le champ, tirées de vitrines réelles : le métier et la ville d'une personne présente, donc jamais une impasse. Les
 * métiers d'un seul mot passent d'abord (plus lisibles), une seule proposition par métier ; la dernière n'a pas de ville.
 */
export function recherchesFrequentes(vitrines: readonly Pick<CarteVitrineDTO, 'metier' | 'ville'>[], lieux: readonly LieuExplorerDTO[]): RechercheFrequente[] {
  const villes = new Map(lieux.filter((lieu) => lieu.ville !== null && lieu.nombre > 0).map((lieu) => [lieu.libelle.toLowerCase(), lieu]))
  const vus = new Set<string>()
  const candidats = vitrines.filter(({ metier }) => {
    const cle = metier.trim().toLowerCase()
    if (cle === '' || vus.has(cle)) return false
    vus.add(cle)
    return true
  })
  const enUnMot = (metier: string): number => (/\s/.test(metier.trim()) ? 1 : 0)
  return [...candidats].sort((a, b) => enUnMot(a.metier) - enUnMot(b.metier)).slice(0, RECHERCHES_FREQUENTES_MAX).map(({ metier, ville }, index) => {
    const terme = metier.trim().toLowerCase()
    const lieu = index < RECHERCHES_FREQUENTES_MAX - 1 && ville ? villes.get(ville.toLowerCase()) : undefined
    const params = new URLSearchParams({ q: terme })
    if (lieu) {
      params.set('pays', lieu.pays.toLowerCase())
      params.set('ville', lieu.slug)
    }
    return { libelle: lieu ? `${terme} à ${lieu.libelle}` : terme, href: `${EXPLORER_CHEMIN}/recherche?${params.toString()}` }
  })
}

/** Nom court d'une personne pour une légende étroite : « Dr Christelle Abena » donne « Christelle ». */
export function prenomDe(nomAffiche: string): string {
  const mots = nomAffiche.split(/\s+/).filter((mot) => mot !== '' && !/^(dr|pr|me)\.?$/i.test(mot))
  return mots[0] ?? nomAffiche
}
