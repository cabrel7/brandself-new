import type {
  CarteRealisationExplorerDTO,
  CarteServiceExplorerDTO,
  CarteVitrineDTO,
  ElementFilDTO,
  FicheProfessionnelExplorerDTO,
  MiniRealisationExplorerDTO,
  MiniServiceExplorerDTO,
  RealisationExplorerDTO,
  ServiceCorrespondantExplorerDTO,
  VitrineLieeExplorerDTO,
} from '../../shared/dto/explorer'
import { displayName } from '../../shared/vitrine'
import type { MediaRow } from '../services/medias'
import { toMediaResource } from './media'
import { asTitre } from './vitrine'

/** Colonnes lues pour une carte : jamais d'e-mail, de téléphone ni de WhatsApp. */
export interface LigneCarteExplorer {
  username: string
  titre: string | null
  prenom: string
  nom: string
  metier: string
  ville: string | null
  accroche: string | null
  photo: MediaRow
}

export function toCarteVitrineResource(ligne: LigneCarteExplorer): CarteVitrineDTO {
  return {
    username: ligne.username,
    nomAffiche: displayName(asTitre(ligne.titre), ligne.prenom, ligne.nom),
    metier: ligne.metier,
    ville: ligne.ville,
    accroche: ligne.accroche ?? '',
    photo: toMediaResource(ligne.photo),
  }
}

/** Vitrine qui porte un service ou une réalisation : de quoi la nommer et la rejoindre, rien de plus. */
export interface LigneVitrineLieeExplorer {
  username: string
  titre: string | null
  prenom: string
  nom: string
  metier: string
  ville: string | null
}

function toVitrineLieeResource(ligne: LigneVitrineLieeExplorer): VitrineLieeExplorerDTO {
  return {
    username: ligne.username,
    nomAffiche: displayName(asTitre(ligne.titre), ligne.prenom, ligne.nom),
    metier: ligne.metier,
    ville: ligne.ville,
  }
}

export interface LigneRealisationExplorer {
  slug: string
  titre: string
  image: MediaRow
  vitrine: LigneVitrineLieeExplorer
}

export function toCarteRealisationResource(ligne: LigneRealisationExplorer): CarteRealisationExplorerDTO {
  return { slug: ligne.slug, titre: ligne.titre, image: toMediaResource(ligne.image), vitrine: toVitrineLieeResource(ligne.vitrine) }
}

/** Domaine lu par jointure : les deux colonnes sont nulles ensemble (métier non rattaché). */
export function toDomaineResource(slug: string | null, libelle: string | null): ElementFilDTO | null {
  return slug === null || libelle === null ? null : { slug, libelle }
}

export interface LigneRealisationListeExplorer extends LigneRealisationExplorer {
  portrait: MediaRow
  domaineSlug: string | null
  domaineLibelle: string | null
}

export function toRealisationExplorerResource(ligne: LigneRealisationListeExplorer): RealisationExplorerDTO {
  const carte = toCarteRealisationResource(ligne)
  return { ...carte, vitrine: { ...carte.vitrine, photo: toMediaResource(ligne.portrait) }, domaine: toDomaineResource(ligne.domaineSlug, ligne.domaineLibelle) }
}

export interface LigneServiceExplorer {
  slug: string
  titre: string
  inclus: string[]
  dureeMin: number | null
  tarif: string
  prixMontant: number | null
  prixDevise: string | null
  /** Image propre du service ; `null` s'il n'en a pas. */
  image: MediaRow | null
  vitrine: LigneVitrineLieeExplorer
}

const TARIFS: ReadonlyArray<CarteServiceExplorerDTO['tarif']> = ['gratuit', 'payant', 'devis']

export interface LigneMiniRealisationExplorer { slug: string, titre: string, image: MediaRow }

export function toMiniRealisationResource(ligne: LigneMiniRealisationExplorer): MiniRealisationExplorerDTO {
  return { slug: ligne.slug, titre: ligne.titre, image: toMediaResource(ligne.image) }
}

export interface LigneMiniServiceExplorer { titre: string, tarif: string, prixMontant: number | null, prixDevise: string | null }

export function toMiniServiceResource(ligne: LigneMiniServiceExplorer): MiniServiceExplorerDTO {
  const tarif = TARIFS.find((t) => t === ligne.tarif) ?? 'devis'
  const payant = tarif === 'payant'
  return { titre: ligne.titre, tarif, prixMontant: payant ? ligne.prixMontant : null, prixDevise: payant ? ligne.prixDevise : null }
}

export function toServiceCorrespondantResource(ligne: LigneMiniServiceExplorer & { dureeMin: number | null }): ServiceCorrespondantExplorerDTO {
  const { titre, tarif, prixMontant, prixDevise } = toMiniServiceResource(ligne)
  return { titre, tarif, prix: prixMontant, devise: prixDevise, duree: ligne.dureeMin }
}

/** Fiche = carte + ses réalisations et ses services (déjà bornés par l'appelant). Aucune colonne privée n'y entre. */
export function toFicheProfessionnelResource(
  ligne: LigneCarteExplorer,
  realisations: LigneMiniRealisationExplorer[],
  services: LigneMiniServiceExplorer[],
  domaine: ElementFilDTO | null,
): FicheProfessionnelExplorerDTO {
  return {
    ...toCarteVitrineResource(ligne),
    realisations: realisations.map(toMiniRealisationResource),
    services: services.map(toMiniServiceResource),
    domaine,
  }
}

export function toCarteServiceResource(ligne: LigneServiceExplorer): CarteServiceExplorerDTO {
  const tarif = TARIFS.find((t) => t === ligne.tarif) ?? 'devis'
  const payant = tarif === 'payant'
  return {
    slug: ligne.slug,
    titre: ligne.titre,
    inclus: ligne.inclus,
    dureeMin: ligne.dureeMin,
    tarif,
    prixMontant: payant ? ligne.prixMontant : null,
    prixDevise: payant ? ligne.prixDevise : null,
    image: ligne.image === null ? null : toMediaResource(ligne.image),
    vitrine: toVitrineLieeResource(ligne.vitrine),
  }
}
