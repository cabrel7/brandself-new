import type { CarteVitrineDTO } from '../../shared/dto/explorer'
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
