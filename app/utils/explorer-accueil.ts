// Accueil d'Explorer (hub) : liens et libellés dérivés des données de l'API. Fonctions pures, sans Vue.
import { ACCUEIL_RANGEE_MIN } from '#shared/dto/explorer'
import type { BesoinExplorerDTO, CarteServiceExplorerDTO, LieuExplorerDTO, MiniServiceExplorerDTO, SelectionExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_CHEMIN, cheminCategorie } from '#shared/explorer'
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

/** Texte de la pastille de prix : « dès 45 000 XAF », « Gratuit », « Sur devis ». */
export function libellePastillePrix(service: Pick<MiniServiceExplorerDTO | CarteServiceExplorerDTO, 'tarif' | 'prixMontant' | 'prixDevise'>): string {
  const prix = prixAffiche(service)
  if (prix === null) return libelleSansPrix(service.tarif)
  return `dès ${prix.nombre}${prix.devise ? ` ${prix.devise}` : ''}`
}

/** Adresse d'exemple montrée dans la bande d'appel aux professionnels. */
export const CHEMIN_EXEMPLE_VITRINE = 'votre-nom'

export const HREF_LIEUX_ANCRE = `${EXPLORER_CHEMIN}#villes`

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
  lieux: readonly Pick<LieuExplorerDTO, 'ville'>[]
  selections: number
}

export interface RangeesAccueil {
  besoins: boolean
  realisations: boolean
  services: boolean
  villes: boolean
  selections: boolean
}

/** Nombre d'entrées montrées par « Près de chez vous » : les villes, ou les pays tant qu'aucune ville n'a de vitrine. */
export function nombreVilles(lieux: readonly Pick<LieuExplorerDTO, 'ville'>[]): number {
  const villes = lieux.filter((lieu) => lieu.ville !== null).length
  return villes > 0 ? villes : lieux.length
}

/** Quelles rangées de l'accueil s'affichent : en dessous du seuil, une rangée paraît vide et l'accueil est plus net sans elle. */
export function rangeesAccueil(effectifs: EffectifsAccueil): RangeesAccueil {
  return {
    besoins: effectifs.besoins >= ACCUEIL_RANGEE_MIN,
    realisations: effectifs.realisations >= ACCUEIL_RANGEE_MIN,
    services: effectifs.services >= ACCUEIL_RANGEE_MIN,
    villes: nombreVilles(effectifs.lieux) >= ACCUEIL_RANGEE_MIN,
    selections: effectifs.selections >= SELECTIONS_MIN,
  }
}

/** Teintes pastel (variables `--teinte-*` de main.css, règle `data-teinte`) des services sans image, en rotation. */
export const TEINTES_SERVICE = ['peche', 'ambre', 'vert', 'rose'] as const
export type TeinteService = (typeof TEINTES_SERVICE)[number]

/**
 * Teinte d'un service sans image : une teinte par position dans la liste, en rotation. Deux cartes voisines (positions
 * consécutives) n'ont donc jamais la même teinte, et le résultat ne change pas d'un rendu à l'autre (rendu serveur compris).
 * `decalage` change le point de départ d'une liste (par exemple le nombre de cartes qui précèdent un groupe).
 */
export function teinteService(index: number, decalage = 0): TeinteService {
  const n = TEINTES_SERVICE.length
  return TEINTES_SERVICE[(((index + decalage) % n) + n) % n] ?? TEINTES_SERVICE[0]
}
