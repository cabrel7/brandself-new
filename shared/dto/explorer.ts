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
  image: MediaDTO
  vitrine: VitrineLieeExplorerDTO
}

export interface AccueilExplorerDTO {
  /** Seuls les domaines et les lieux qui ont au moins une vitrine sont listés. */
  domaines: EnfantExplorerDTO[]
  lieux: LieuExplorerDTO[]
  nouveautes: CarteVitrineDTO[]
  /** Dernières réalisations des vitrines visibles (vide tant qu'il n'y en a pas). */
  realisations: CarteRealisationExplorerDTO[]
}

/** Liste des professionnels, ordonnée par `tri` : le client regroupe les lignes consécutives. */
export interface PageProfessionnelsExplorerDTO {
  vitrines: CarteVitrineDTO[]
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
