import type { CarteRealisationExplorerDTO, CarteServiceExplorerDTO, CarteVitrineDTO, VitrineLieeExplorerDTO } from '../../shared/dto/explorer'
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

export interface LigneServiceExplorer {
  slug: string
  titre: string
  inclus: string[]
  dureeMin: number | null
  tarif: string
  prixMontant: number | null
  prixDevise: string | null
  image: MediaRow
  vitrine: LigneVitrineLieeExplorer
}

const TARIFS: ReadonlyArray<CarteServiceExplorerDTO['tarif']> = ['gratuit', 'payant', 'devis']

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
    image: toMediaResource(ligne.image),
    vitrine: toVitrineLieeResource(ligne.vitrine),
  }
}
