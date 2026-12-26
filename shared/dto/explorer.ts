import type { MediaDTO } from './media'
import type { ManqueExplorer } from '../explorer'

/**
 * Explorer v1 : formes des réponses. Jamais d'e-mail, de téléphone ni de WhatsApp : uniquement ce que la
 * vitrine publique montre déjà.
 */

export interface CarteVitrineDTO {
  username: string
  nomAffiche: string
  metier: string
  ville: string | null
  accroche: string
  photo: MediaDTO
}

/** Réalisation montrée sur la fiche d'un professionnel (au plus FICHE_REALISATIONS_MAX). */
export interface MiniRealisationExplorerDTO {
  slug: string
  titre: string
  image: MediaDTO
}

/** Service montré sur la fiche d'un professionnel (au plus FICHE_SERVICES_MAX). Prix en unité mineure. */
export interface MiniServiceExplorerDTO {
  titre: string
  tarif: 'gratuit' | 'payant' | 'devis'
  prixMontant: number | null
  prixDevise: string | null
}

/** Carte enrichie : portrait + ses réalisations et ses services (page Professionnels, « À la une »). */
export interface FicheProfessionnelExplorerDTO extends CarteVitrineDTO {
  realisations: MiniRealisationExplorerDTO[]
  services: MiniServiceExplorerDTO[]
}

export const FICHE_REALISATIONS_MAX = 2
export const FICHE_SERVICES_MAX = 2

/**
 * Accueil : au plus ce nombre d'éléments d'une MÊME vitrine dans une rangée (services, réalisations), et les éléments de vitrines
 * différentes sont entrelacés (jamais deux services d'une même personne qui se suivent tant qu'une autre vitrine peut passer entre).
 */
export const ACCUEIL_PAR_VITRINE_MAX = 2
/** Une rangée de l'accueil n'est affichée qu'à partir de ce nombre d'éléments (sinon elle paraît vide). */
export const ACCUEIL_RANGEE_MIN = 3

/**
 * Entrée « Explorer par besoin » : configuration éditoriale (shared/explorer-besoins.ts), PAS une table.
 * `nombre` = vitrines visibles des domaines liés. `visuel` = fichier de /explorer/besoins/<visuel>.webp.
 */
export interface BesoinExplorerDTO {
  slug: string
  libelle: string
  description: string
  icone: string
  visuel: string
  nombre: number
  /** Domaine principal vers lequel mène la tuile ; null = recherche. */
  domaineSlug: string | null
}

/** Sélection éditoriale (shared/explorer-besoins.ts) : un projet qui demande plusieurs métiers. */
export interface SelectionExplorerDTO {
  slug: string
  titre: string
  description: string
  metiers: ElementFilDTO[]
  nombre: number
}

export interface ElementFilDTO {
  slug: string
  libelle: string
}

export interface EnfantExplorerDTO extends ElementFilDTO {
  /** Nombre de vitrines visibles dans le sous-arbre. */
  nombre: number
}

export interface PageListeDTO {
  titre: string
  description: string | null
  fil: ElementFilDTO[]
  enfants: EnfantExplorerDTO[]
  vitrines: CarteVitrineDTO[]
  total: number
  page: number
  pages: number
  /** Page 1 avec assez de vitrines : sinon la page porte `noindex, follow`. */
  indexable: boolean
}

export interface LieuExplorerDTO {
  pays: string
  ville: string | null
  slug: string
  libelle: string
  nombre: number
}

/** Vitrine qui porte un service ou une réalisation affichés dans Explorer. */
export interface VitrineLieeExplorerDTO {
  username: string
  nomAffiche: string
  metier: string
  ville: string | null
}

/** Réalisation d'une vitrine visible : l'image mène toujours à la vitrine de son auteur. */
export interface CarteRealisationExplorerDTO {
  slug: string
  titre: string
  image: MediaDTO
  vitrine: VitrineLieeExplorerDTO
}

/** Service actif d'une vitrine visible. Le prix est en unité mineure de sa devise (XAF et XOF : francs). */
export interface CarteServiceExplorerDTO {
  slug: string
  titre: string
  inclus: string[]
  dureeMin: number | null
  tarif: 'gratuit' | 'payant' | 'devis'
  prixMontant: number | null
  prixDevise: string | null
  /** Image PROPRE du service ; null s'il n'en a pas (jamais la photo de profil : l'interface montre alors un fond de couleur). */
  image: MediaDTO | null
  vitrine: VitrineLieeExplorerDTO
}

export interface AccueilExplorerDTO {
  /** Listes COMPLÈTES : tous les domaines actifs, tous les pays ouverts et leurs villes actives, même à 0 vitrine (`nombre` peut valoir 0). */
  domaines: EnfantExplorerDTO[]
  lieux: LieuExplorerDTO[]
  nouveautes: CarteVitrineDTO[]
  /** Dernières réalisations des vitrines visibles (vide tant qu'il n'y en a pas). */
  realisations: CarteRealisationExplorerDTO[]
  /** Besoins qui ont au moins une vitrine (config éditoriale + comptage). Vide ⇒ la rangée n'est pas affichée. */
  besoins: BesoinExplorerDTO[]
  /** Vitrine du jour (rotation déterministe parmi les visibles avec photo + réalisation) ; null sinon. */
  aLaUne: FicheProfessionnelExplorerDTO | null
  /** Deux autres fiches pour accompagner « À la une » (vide si moins de 3 vitrines au total). */
  voisines: FicheProfessionnelExplorerDTO[]
  /** Services récents des vitrines visibles (carrousel). */
  services: CarteServiceExplorerDTO[]
  /** Sélections éditoriales dont les métiers ont au moins une vitrine. */
  selections: SelectionExplorerDTO[]
}

/** Liste des professionnels, ordonnée par `tri` : le client regroupe les lignes consécutives. */
export interface PageProfessionnelsExplorerDTO {
  vitrines: FicheProfessionnelExplorerDTO[]
  /**
   * Clé de regroupement OPAQUE de chaque ligne de `vitrines` (même longueur, même ordre) : le métier ou la
   * ville NORMALISÉS (`normaliserTerme` : casse et accents ignorés, comme le tri) ou la lettre du nom de
   * famille selon `tri` ; null si la ville est inconnue. Deux lignes sont dans le même groupe si et seulement
   * si leurs clés sont égales, et les groupes restent contigus. Ne JAMAIS l'afficher : le titre d'un groupe
   * est le `metier`, la `ville` (« Sans ville » si null) ou la lettre de la première ligne du groupe.
   */
  groupes: Array<string | null>

  total: number
  page: number
  pages: number
}

/** Tranche de budget (XAF et XOF seulement : même valeur) : nombre de services dont le prix de départ y entre. */
export interface TrancheBudgetExplorerDTO {
  cle: 'moins-25000' | '25000-100000' | 'plus-100000'
  nombre: number
}

export interface PageServicesExplorerDTO {
  services: CarteServiceExplorerDTO[]
  total: number
  page: number
  pages: number
  tranches: TrancheBudgetExplorerDTO[]
}

export interface RechercheDTO {
  resultats: CarteVitrineDTO[]
  total: number
  page: number
  pages: number
  categories: ElementFilDTO[]
}

export interface MetierExplorerDTO {
  id: string
  libelle: string
  chemin: string
}

export interface StudioExplorerDTO {
  /** Position de l'interrupteur : le professionnel veut apparaître. */
  interrupteur: boolean
  /** La vitrine est visible dans Explorer en ce moment. */
  visible: boolean
  /** Date (ISO 8601) d'ouverture à Explorer ; null si le professionnel s'est retiré ou n'a jamais été ouvert. */
  ouvertLe: string | null
  exclusion: { motif: string } | null
  manques: ManqueExplorer[]
  metier: MetierExplorerDTO | null
  /** Ville reconnue dans la liste d'Explorer ; null si la ville saisie n'est pas reconnue. */
  villeReconnue: string | null
  paysOuvert: boolean
  /**
   * L'avis « votre vitrine apparaît dans Explorer » reste à montrer : vitrine ouverte par défaut, sans décision du professionnel
   * (`explorer_choisi_le` NULL), avis pas encore vu et vitrine non exclue. Aucun e-mail ni délai.
   */
  avisAVoir: boolean
}
