import type { PropositionOnboardingDTO } from '#shared/dto'
import { DUREES_PROPOSEES } from '#shared/ia'
import type { OnboardingEtape } from '#shared/onboarding'
import { metaStudio } from '#shared/services'
import { TITRES } from '#shared/vitrine'
import type { Titre } from '#shared/vitrine'

/** Valeur du sélecteur pour « pas de titre » (le serveur attend `null`). */
export const TITRE_AUCUN = 'aucun'

const SECONDES_PAR_MINUTE = 60

/** Titre de l'écran (`h1`) : celui de l'étape 3 et 4 est plus long que le libellé de la barre de progression. */
export const TITRES_ECRAN: Record<OnboardingEtape, string> = {
  1: 'Qui êtes-vous ?',
  2: 'Votre photo',
  3: 'Voici notre proposition',
  4: 'Choisissez votre adresse',
}

export const SOUS_TITRES_ECRAN: Record<OnboardingEtape, string> = {
  1: '',
  2: '',
  3: 'Nous avons rédigé une première version pour vous. Choisissez et corrigez.',
  4: '',
}

export const SOUS_TITRE_REPLI =
  'Nous avons préparé une première version à partir de vos réponses. Modifiez-la librement.'

export const MESSAGE_ATTENTE = 'Nous rédigeons votre proposition…'
export const MESSAGE_ATTENTE_LONGUE = 'Encore un instant, nous relisons chaque phrase.'

/** Formulaire de l'étape 1 (valeurs de saisie, avant envoi). */
export interface IdentiteForm {
  titre: string
  prenom: string
  nom: string
  metier: string
  ville: string
  pays: string
}

type ServicePropose = PropositionOnboardingDTO['services'][number]

/** Service de l'étape 3 tel que la personne le modifie (formulaire, avant envoi). */
export interface ServiceModifiable {
  titre: string
  description: string
  /** `null` : service sur devis (jamais de durée) ou durée à choisir. */
  dureeMin: number | null
  actif: boolean
}

/** Corps d'un service de l'étape 3 (voir `schemaOnboardingServiceModifie`). */
export interface ServiceEnvoye {
  titre: string
  description: string
  dureeMin: number | null
  actif: boolean
}

/** Corps de l'étape 3 (voir `schemaOnboardingProposition`). */
export interface PropositionEnvoyee {
  etape: 3
  accroche: string
  presentation: string
  services: ServiceEnvoye[]
}

/** Brouillon déjà enregistré à l'étape 3 (champs utiles à la reprise). */
export interface BrouillonProposition {
  accroche: string
  presentation: string
  services: ReadonlyArray<{ titre: string, description: string | null, dureeMin: number | null, actif: boolean }>
}

/** Ligne de méta d'un service proposé : aucun prix n'est inventé, tout est « Sur devis ». */
export function metaServicePropose(service: Pick<ServicePropose, 'type' | 'nbSeances' | 'dureeMin'>): string {
  return metaStudio({ type: service.type, tarif: 'devis', nbSeances: service.nbSeances, dureeMin: service.dureeMin, actif: true })
}

/** Un service sur devis n'a jamais de durée. */
export function serviceSansDuree(service: Pick<ServicePropose, 'type'>): boolean {
  return service.type === 'devis'
}

/** Valeur de départ : la proposition de l'IA, tous les services proposés. */
export function servicesDepuisProposition(proposition: PropositionOnboardingDTO): ServiceModifiable[] {
  return proposition.services.map((service) => ({
    titre: service.titre,
    description: service.description,
    dureeMin: serviceSansDuree(service) ? null : service.dureeMin,
    actif: true,
  }))
}

/** Reprise : le brouillon enregistré réalimente chaque service ; à défaut, la proposition de l'IA. */
export function servicesDepuisBrouillon(
  proposition: PropositionOnboardingDTO,
  brouillon: BrouillonProposition,
): ServiceModifiable[] {
  const depart = servicesDepuisProposition(proposition)
  return depart.map((service, index) => {
    const enregistre = brouillon.services[index]
    if (!enregistre) return service
    return {
      titre: enregistre.titre,
      description: enregistre.description ?? '',
      dureeMin: serviceSansDuree(proposition.services[index] ?? { type: 'devis' }) ? null : enregistre.dureeMin,
      actif: enregistre.actif,
    }
  })
}

/** Corps de l'étape 3 : textes nettoyés, jamais de durée pour un service sur devis. */
export function corpsProposition(
  saisie: { accroche: string, presentation: string, services: readonly ServiceModifiable[] },
  proposition: PropositionOnboardingDTO,
): PropositionEnvoyee {
  return {
    etape: 3,
    accroche: saisie.accroche.trim(),
    presentation: saisie.presentation.trim(),
    services: saisie.services.map((service, index) => ({
      titre: service.titre.trim(),
      description: service.description.trim(),
      dureeMin: serviceSansDuree(proposition.services[index] ?? { type: 'devis' }) ? null : service.dureeMin,
      actif: service.actif,
    })),
  }
}

/** Clé d'erreur d'un champ d'un service (`services.<i>.<champ>`), identique à celle de l'API. */
export type ChampServiceInscription = 'titre' | 'description' | 'dureeMin'
export const CHAMPS_SERVICE: readonly ChampServiceInscription[] = ['titre', 'description', 'dureeMin']
export type CleErreurService = `services.${number}.${ChampServiceInscription}`
export function cleErreurService(index: number, champ: ChampServiceInscription): CleErreurService {
  return `services.${index}.${champ}`
}

/** Durées du sélecteur ; une durée déjà enregistrée hors liste (réglée dans le studio) reste choisie. */
export function dureesDisponibles(courante: number | null): number[] {
  const liste: number[] = [...DUREES_PROPOSEES]
  if (courante !== null && !liste.includes(courante)) liste.push(courante)
  return liste.sort((a, b) => a - b)
}

/** `retryAfter` (secondes) -> message de patience pour une limite de demandes IA atteinte. */
export function messageTropDeDemandes(retryAfter: number | null): string {
  if (retryAfter === null) return 'Vous avez demandé beaucoup de propositions. Réessayez dans un moment.'
  const minutes = Math.max(1, Math.ceil(retryAfter / SECONDES_PAR_MINUTE))
  return `Vous avez demandé beaucoup de propositions. Réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}.`
}

/** Valeur du sélecteur de titre -> titre envoyé au serveur (`null` = sans titre). */
export function versTitre(valeur: string): Titre | null {
  return TITRES.find((titre) => titre === valeur) ?? null
}
