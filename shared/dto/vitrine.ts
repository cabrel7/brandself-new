import type { Palette } from '../palettes'
import type { NextStep, PublicationField, Titre } from '../vitrine'
import type { MediaDTO, SeoPublicDTO } from './media'

export interface VitrineStudioDTO {
  username: string
  titre: Titre | null
  prenom: string
  nom: string
  nomAffiche: string
  metier: string
  ville: string | null
  pays: string | null
  accroche: string | null
  bio: string | null
  photo: MediaDTO | null
  emailContact: string | null
  telephone: string | null
  whatsapp: string | null
  palette: Palette
  fuseau: string
  publiee: boolean
  publieeLe: string | null
  /** A2 : vitrine bloquée par l'administration (le motif est visible du professionnel seulement). */
  blocageAdmin: boolean
  blocageMotif: string | null
  creeLe: string
  modifieLe: string
  /** Texte Google saisi par l'utilisateur (null = automatique). */
  seoTitre: string | null
  seoDescription: string | null
  /** Texte automatique résolu SANS les textes saisis (IA fraîche, sinon gabarit). */
  seoAuto: { titre: string, description: string, origine: 'ia' | 'gabarit' }
}

export interface StudioResumeDTO {
  compteurs: {
    services: number
    realisations: number
    temoignages: number
    liens: number
  }
  prochaineEtape: NextStep | null
  manquantsPourPublier: PublicationField[]
  /** S11 #185 : totaux des 7 derniers jours, lus dans `statistiques_jour`/`vues`. */
  statistiques7j: { visites: number, clics: number, reservations: number }
}

export interface VitrinePubliqueDTO {
  username: string
  titre: Titre | null
  nomAffiche: string
  prenom: string
  nom: string
  metier: string
  ville: string
  pays: string
  paysLibelle: string
  accroche: string | null
  bio: string | null
  photo: MediaDTO | null
  contact: {
    email: string | null
    telephone: string | null
    whatsapp: string | null
  }
  palette: Palette
  fuseau: string
  seo: SeoPublicDTO
  /** ISO 8601 : `lastmod` et `og:updated_time`. */
  modifieLe: string
  /** S10 : badge « Créé avec jesuis.pro » (plan gratuit). Le statut d'abonnement n'est jamais exposé publiquement. */
  badgeBrandself: boolean
}

/** Nombre d'éléments visibles (`actif`) par liste, et présence d'un agenda public : navigation. */
export interface ContenusPublicsDTO {
  services: number
  realisations: number
  agenda: boolean
}

/**
 * Profil social que le professionnel affiche publiquement (lien visible de sa page de liens) : schema.org `sameAs`.
 * Jamais whatsapp, e-mail ni téléphone.
 */
export interface ProfilSocialPublicDTO {
  plateforme: string
  url: string
}

/** Enveloppe de GET /api/public/:username. `vitrine` reste la liste blanche S2. */
export interface VitrinePubliqueReponse {
  vitrine: VitrinePubliqueDTO
  contenus: ContenusPublicsDTO
  /** Profils sociaux visibles publiquement (liste blanche de plateformes, https, dédoublonnés, 10 au plus). */
  reseaux: ProfilSocialPublicDTO[]
}
