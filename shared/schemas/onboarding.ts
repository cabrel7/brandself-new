import { z } from 'zod'
import { SERVICES_PROPOSES } from '../ia'
import { PALETTES } from '../palettes'
import { DUREE_MIN_MAX, DUREE_MIN_MIN, SERVICE_DESCRIPTION_MAX, SERVICE_TITRE_MAX } from '../services'
import { ACCROCHE_MAX, BIO_MAX, PAYS_CODES, VILLE_MAX } from '../vitrine'
import { champMetier, champNom, champPrenom, champTitre } from './vitrine'
import { schemaUsername } from './username'

// S8 §3.3 : une étape = un schéma strict ; l'union est discriminée par `etape`.

export const schemaOnboardingIdentite = z.strictObject({
  etape: z.literal(1),
  titre: champTitre,
  prenom: champPrenom,
  nom: champNom,
  metier: champMetier,
  ville: z.string().trim().min(1, 'La ville est requise.').max(VILLE_MAX, 'La ville est trop longue.'),
  pays: z.enum(PAYS_CODES, 'Pays inconnu.'),
})

export const schemaOnboardingPhoto = z.strictObject({
  etape: z.literal(2),
  photoMediaId: z.uuid('Photo invalide.'),
})

/**
 * Un service proposé par l'IA, tel que la personne l'a modifié. Le client n'envoie QUE ce qu'elle peut changer (titre, description, durée,
 * interrupteur) : le type et le nombre de séances restent ceux de la génération (relus par le serveur), le tarif, le slug et la vedette sont
 * calculés à la publication. Un titre vide n'est toléré que sur un service désactivé (le serveur garde alors le titre proposé).
 */
export const schemaOnboardingServiceModifie = z
  .strictObject({
    titre: z.string().trim().max(SERVICE_TITRE_MAX, `Le titre est limité à ${SERVICE_TITRE_MAX} caractères.`),
    description: z
      .string()
      .trim()
      .max(SERVICE_DESCRIPTION_MAX, `La description est limitée à ${SERVICE_DESCRIPTION_MAX} caractères.`)
      .transform((valeur) => (valeur === '' ? null : valeur)),
    dureeMin: z
      .int('La durée doit être un nombre entier de minutes.')
      .min(DUREE_MIN_MIN, `La durée minimale est de ${DUREE_MIN_MIN} minutes.`)
      .max(DUREE_MIN_MAX, `La durée maximale est de ${DUREE_MIN_MAX} minutes.`)
      .nullable(),
    actif: z.boolean(),
  })
  .superRefine((service, contexte) => {
    if (service.actif && service.titre === '') {
      contexte.addIssue({ code: 'custom', path: ['titre'], message: 'Le titre est requis.' })
    }
  })

/** Étape 3 : la personne relit et corrige la proposition (accroche, présentation, services). Les textes sont nettoyés par le serveur. */
export const schemaOnboardingProposition = z.strictObject({
  etape: z.literal(3),
  accroche: z
    .string()
    .trim()
    .min(1, 'Écrivez votre accroche.')
    .max(ACCROCHE_MAX, `L’accroche est limitée à ${ACCROCHE_MAX} caractères.`),
  presentation: z
    .string()
    .trim()
    .min(1, 'Écrivez quelques mots de présentation.')
    .max(BIO_MAX, `La présentation est limitée à ${BIO_MAX} caractères.`),
  services: z.array(schemaOnboardingServiceModifie).length(SERVICES_PROPOSES),
})

export const schemaOnboardingEtape = z.discriminatedUnion('etape', [
  schemaOnboardingIdentite,
  schemaOnboardingPhoto,
  schemaOnboardingProposition,
])

export const schemaOnboardingTerminer = z.strictObject({
  username: schemaUsername,
  palette: z.enum(PALETTES, 'Palette inconnue.'),
})

/** Corps de `generer` : vide et strict. */
export const schemaOnboardingGenerer = z.strictObject({})

/** Un identifiant invalide est traité comme introuvable (404) par la route : pas de 400. */
export const schemaGenerationIdParams = z.strictObject({ id: z.uuid() })

export type OnboardingIdentiteInput = z.infer<typeof schemaOnboardingIdentite>
export type OnboardingPhotoInput = z.infer<typeof schemaOnboardingPhoto>
export type OnboardingPropositionInput = z.infer<typeof schemaOnboardingProposition>
export type OnboardingEtapeInput = z.infer<typeof schemaOnboardingEtape>
export type OnboardingTerminerInput = z.infer<typeof schemaOnboardingTerminer>
