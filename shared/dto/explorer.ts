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

export interface AccueilExplorerDTO {
  /** Seuls les domaines et les lieux qui ont au moins une vitrine sont listés. */
  domaines: EnfantExplorerDTO[]
  lieux: LieuExplorerDTO[]
  nouveautes: CarteVitrineDTO[]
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
  /** Date (ISO 8601) d'apparition prévue ; dans le futur : en attente. */
  ouvertLe: string | null
  exclusion: { motif: string } | null
  manques: ManqueExplorer[]
  metier: MetierExplorerDTO | null
  /** Ville reconnue dans la liste d'Explorer ; null si la ville saisie n'est pas reconnue. */
  villeReconnue: string | null
  paysOuvert: boolean
  /** Un avis de prévenance reste à montrer au professionnel dans le studio. */
  avisAVoir: boolean
}
