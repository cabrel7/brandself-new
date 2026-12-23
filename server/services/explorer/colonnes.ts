// Explorer v1 : colonnes lues pour une carte de vitrine. Jamais d'e-mail, de téléphone ni de WhatsApp.
import { getTableColumns } from 'drizzle-orm'
import { medias, vitrines } from '../../../shared/db/schema'

export const colonnesCarte = {
  username: vitrines.username,
  titre: vitrines.titre,
  prenom: vitrines.prenom,
  nom: vitrines.nom,
  metier: vitrines.metier,
  ville: vitrines.ville,
  accroche: vitrines.accroche,
  photo: getTableColumns(medias),
}

/** Carte + identifiant interne (jamais renvoyé : sert à charger les réalisations et services de la fiche). */
export const colonnesFiche = { id: vitrines.id, ...colonnesCarte }
