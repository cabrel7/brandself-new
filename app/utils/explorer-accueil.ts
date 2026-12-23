// Accueil d'Explorer (hub) : liens et libellés dérivés des données de l'API. Fonctions pures, sans Vue.
import type { BesoinExplorerDTO, CarteServiceExplorerDTO, MiniServiceExplorerDTO, SelectionExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_CHEMIN, cheminCategorie } from '#shared/explorer'
import { EXPLORER_BESOINS_DOSSIER_VISUELS } from '#shared/explorer-besoins'
import { libelleSansPrix, prixAffiche } from '~/utils/explorer-budget'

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
