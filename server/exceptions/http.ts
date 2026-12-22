import { ERROR_STATUS } from '../../shared/erreurs'
import type { ErrorCode } from '../../shared/erreurs'
import { VEDETTE_MAX } from '../../shared/listes'

/**
 * Messages affichables (français, vouvoiement). Les services lèvent des erreurs métier
 * sans connaître HTTP ; `defineApiHandler` (server/utils/api.ts) les traduit en H3Error.
 */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION: 'Certaines informations sont invalides. Vérifiez les champs signalés.',
  FICHIER_MANQUANT: 'Aucun fichier n’a été reçu. Choisissez une photo et réessayez.',
  CONFIRMATION_INVALIDE: 'La phrase de confirmation est incorrecte.',
  SESSION_TROP_ANCIENNE: 'Pour votre sécurité, reconnectez-vous avant de poursuivre.',
  VITRINE_INTROUVABLE: 'Cette vitrine n’existe pas ou n’est plus publiée.',
  MEDIA_INTROUVABLE: 'Cette image est introuvable.',
  APPAREIL_INTROUVABLE: 'Cet appareil est introuvable.',
  VITRINE_EXISTE: 'Vous avez déjà une vitrine.',
  USERNAME_PRIS: 'Cette adresse est déjà utilisée. Choisissez-en une autre.',
  TAILLE_REQUISE: 'La taille du fichier doit être indiquée.',
  FICHIER_TROP_LOURD: 'Ce fichier est trop lourd. La taille maximale est de 10 Mo.',
  TYPE_NON_SUPPORTE: 'Ce format n’est pas pris en charge. Utilisez une image JPEG, PNG ou WebP.',
  IMAGE_ILLISIBLE: 'Cette image est illisible. Essayez avec un autre fichier.',
  IMAGE_TROP_GRANDE: 'Cette image est trop grande. Réduisez ses dimensions et réessayez.',
  MEDIA_INVALIDE: 'Cette image n’est pas utilisable.',
  PUBLICATION_INCOMPLETE: 'Complétez votre vitrine avant de la publier.',
  SESSION_ACTUELLE: 'Vous ne pouvez pas déconnecter l’appareil que vous utilisez.',
  SERVICE_INTROUVABLE: 'Ce service est introuvable.',
  REALISATION_INTROUVABLE: 'Cette réalisation est introuvable.',
  TEMOINAGE_INTROUVABLE: 'Ce témoignage est introuvable.',
  LIEN_INTROUVABLE: 'Ce lien est introuvable.',
  LIEN_COHERENCE: 'Ce type de lien n’accepte pas ces informations.',
  DISPONIBILITES_INVALIDES: 'Ces disponibilités se chevauchent ou sont invalides.',
  INDISPONIBILITE_INTROUVABLE: 'Cette indisponibilité est introuvable.',
  INDISPONIBILITE_EXISTANTE: 'Cette date est déjà indisponible.',
  INDISPONIBILITE_DATE_PASSEE: 'Cette date est déjà passée. Choisissez une date à venir.',
  RESERVATION_INTROUVABLE: 'Cette réservation est introuvable.',
  MESSAGE_INTROUVABLE: 'Ce message est introuvable.',
  CRENEAU_INDISPONIBLE: 'Ce créneau n’est pas disponible.',
  CRENEAU_PRIS: 'Ce créneau vient d’être réservé. Choisissez-en un autre.',
  TRANSITION_RESERVATION_INVALIDE: 'Cette réservation ne peut pas passer à ce statut.',
  CONFIRMATION_RESERVATION_INVALIDE: 'Ce lien de confirmation est invalide.',
  CONFIRMATION_EXPIREE: 'Ce lien de confirmation a expiré.',
  DEMANDE_NON_AUTORISEE: 'Ce service doit être réservé avec un créneau.',
  DEMANDE_INTROUVABLE: 'Cette demande est introuvable.',
  TRANSITION_DEMANDE_INVALIDE: 'Cette demande ne peut pas passer à ce statut.',
  SERVICE_UTILISE: 'Ce service est lié à une réservation ou une demande. Masquez-le plutôt que de le supprimer.',
  VEDETTE_COMPLETE: `Vous avez déjà ${VEDETTE_MAX} éléments en vedette. Retirez-en un pour en mettre un autre en avant.`,
  ORDRE_INVALIDE: 'L’ordre envoyé n’est plus à jour. Rechargez la page et réessayez.',
  PAIEMENT_EN_LIGNE_INDISPONIBLE: 'Le paiement en ligne n’est pas encore disponible. Choisissez le règlement sur place.',
  ONBOARDING_INCOMPLET: 'Il manque encore une étape avant de continuer.',
  ONBOARDING_TERMINE: 'Votre vitrine est déjà créée. Retrouvez-la dans votre studio.',
  PROPOSITION_INDISPONIBLE: 'La proposition n’est pas encore prête. Patientez un instant.',
  GENERATION_INTROUVABLE: 'Cette proposition est introuvable.',
  JETON_INVALIDE: 'Ce lien n’est pas valide.',
  JETON_EXPIRE: 'Ce lien a expiré. Vous pouvez gérer vos e-mails depuis votre compte.',
  VITRINE_NON_PUBLIEE: 'Publiez votre vitrine avant de la partager.',
  ETAPE_INCONNUE: 'Cette étape n’existe pas.',
  LIMITE_PLAN_ATTEINTE: 'Vous avez atteint la limite du plan gratuit.',
  RESERVATIONS_INDISPONIBLES: 'Ce professionnel ne prend plus de nouvelle réservation en ligne ce mois-ci. Vous pouvez le contacter directement.',
  PAIEMENT_INDISPONIBLE: 'Le paiement en ligne n’est pas disponible pour le moment.',
  FOURNISSEUR_INDISPONIBLE: 'L’opérateur ne répond pas. Réessayez dans un instant.',
  MOYEN_PAIEMENT_INVALIDE: 'Ce moyen de paiement n’est pas disponible.',
  DEVISE_NON_PAYABLE: 'Cette devise n’est pas encore acceptée.',
  TELEPHONE_INVALIDE: 'Ce numéro ne correspond pas à l’opérateur choisi.',
  PAIEMENT_EN_COURS: 'Un paiement est déjà en cours. Validez-le sur votre téléphone.',
  PAIEMENT_REFUSE: 'L’opérateur a refusé la demande. Vérifiez le numéro.',
  PAIEMENT_INTROUVABLE: 'Ce paiement est introuvable.',
  // Webhooks : corps minimal, aucun détail sur la cause (aucun oracle pour un appelant non authentifié).
  SIGNATURE_INVALIDE: 'Signature invalide.',
  FOURNISSEUR_INCONNU: 'Ressource introuvable.',
  WEBHOOK_NON_CONFIGURE: 'Service indisponible.',
  CORPS_TROP_GROS: 'Corps de requête trop volumineux.',
  CORPS_ILLISIBLE: 'Corps de requête illisible.',
  TROP_DE_REQUETES: 'Trop de tentatives. Réessayez dans quelques instants.',
  LIMITEUR_INDISPONIBLE: 'Le formulaire est temporairement indisponible. Réessayez dans quelques instants.',
  STATISTIQUES_PERIODE_INTERDITE: 'Cette période de statistiques n’est pas incluse dans votre plan.',
  // S16 : serveur MCP (plan payant).
  MCP_INACTIF: 'Le serveur MCP est désactivé.',
  AUTHENTIFICATION_REQUISE: 'Authentification requise.',
  PLAN_PAYANT_REQUIS: 'Réservé au plan payant.',
  PORTÉE_INSUFFISANTE: 'Portée insuffisante pour cet outil.',
  ASSISTANT_INTROUVABLE: 'Cet assistant est introuvable.',
  IDEMPOTENCE_ARGUMENTS_DIFFERENTS: 'Cette clé d’idempotence a déjà servi pour une autre demande. Utilisez une nouvelle clé pour une nouvelle demande.',
  // A1 : administration. Le message de REAUTH_INVALIDE ne dit jamais si le code est faux, expiré ou déjà utilisé.
  REAUTH_REQUISE: 'Cette action demande un code de confirmation. Demandez-le, puis saisissez-le pour continuer.',
  REAUTH_INVALIDE: 'Ce code de confirmation n’est pas valide. Demandez-en un nouveau.',
  COMPTE_ADMIN: 'Ce compte est un compte d’administration : il ne peut pas être supprimé depuis le studio.',
  MOTIF_REQUIS: 'Indiquez le motif de cette action (au moins 5 caractères).',
  UTILISATEUR_INTROUVABLE: 'Cet utilisateur est introuvable.',
  VITRINE_BLOQUEE_ADMIN: 'Cette vitrine est bloquée par l’administration.',
  IDEMPOTENCE_CONFLIT: 'Cette demande a déjà été reçue avec un contenu différent.',
  CLE_IDEMPOTENCE_REQUISE: 'La clé d’idempotence est requise pour cette action.',
  CONFIRMATION_EMAIL_INVALIDE: 'L’adresse e-mail de confirmation ne correspond pas.',
  ETAT_DEJA_APPLIQUE: 'Cet état est déjà appliqué.',
  PAIEMENT_OUVERT: 'Un paiement est déjà en cours pour cet abonnement.',
  DEJA_PAYE: 'Ce paiement est déjà confirmé.',
  PAIEMENT_NON_ELIGIBLE: 'Ce paiement ne peut pas être marqué comme payé.',
  REVERIFICATION_REQUISE: 'Vérifiez d’abord ce paiement auprès du fournisseur.',
  RAPPEL_RECENT: 'Un rappel a déjà été envoyé récemment.',
  ABONNEMENT_INTROUVABLE: 'Cet abonnement est introuvable.',
  ABONNEMENT_ECHU: 'Cet abonnement est échu et sa période de grâce est terminée : un rappel n’est plus possible.',
  EXPORT_TROP_GRAND: 'Cet export dépasse la taille autorisée : réduisez la période.',
  // A4 : supervision et réglages. `INSCRIPTIONS_FERMEES` reste neutre : il ne dit rien d'une adresse en particulier.
  MAINTENANCE: 'Le service est en maintenance. Réessayez dans quelques minutes.',
  INSCRIPTIONS_FERMEES: 'Les inscriptions sont momentanément fermées.',
  REGLAGE_INCONNUE: 'Ce réglage est introuvable.',
  REGLAGE_INVALIDE: 'Cette valeur n’est pas acceptée pour ce réglage.',
  REGLAGE_LECTURE_SEULE: 'Ce réglage ne peut pas être modifié depuis l’administration.',
  JOB_NON_RELANCABLE: 'Cette tâche ne peut pas être relancée.',
  JOB_INTROUVABLE: 'Cette tâche est introuvable.',
  // A5 : catalogues et versions de configuration.
  CATALOGUE_ENTREE_UTILISEE: 'Cette entrée est utilisée par des vitrines : désactivez-la plutôt que de la supprimer.',
  PRIX_CHANGE: 'Le prix a changé. Vérifiez le nouveau montant avant de payer.',
  IMPACT_CHANGE: 'L’impact a changé depuis votre aperçu. Relisez-le avant d’activer cette version.',
  CANAL_INDISPONIBLE: 'Ce moyen de recevoir un code n’est pas disponible pour ce pays. Choisissez-en un autre.',
  VERSION_NON_ACTIVABLE: 'Cette version ne peut pas être activée dans son état actuel.',
  VARIABLE_INCONNUE: 'Le gabarit contient une variable inconnue.',
  ESSAI_LIMITE: 'Vous avez atteint la limite d’essais. Réessayez dans un moment.',
  NOM_BLOQUE: 'Cette adresse n’est pas disponible. Choisissez-en une autre.',
  FUSEAU_INCONNU: 'Ce fuseau horaire est inconnu.',
  RECHERCHE_INVALIDE: 'Cette recherche n’est pas valide. Précisez votre besoin en quelques mots.',
  CATEGORIE_INTROUVABLE: 'Cette catégorie n’existe pas ou ne contient pas encore de vitrine.',
  LIEU_INTROUVABLE: 'Ce lieu n’existe pas ou ne compte pas encore de vitrine.',
  EXPLORER_EXCLUE: 'Votre vitrine a été retirée d’Explorer par notre équipe.',
  METIER_INTROUVABLE: 'Ce métier n’est pas dans la liste d’Explorer. Choisissez-en un dans les propositions.',
  ERREUR_INTERNE: 'Une erreur est survenue de notre côté. Réessayez dans un instant.',
}

export type ErrorExtra = Record<string, unknown>

export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status: number,
    public readonly data?: ErrorExtra,
  ) {
    super(message)
    this.name = new.target.name
  }
}

function fromCode(code: ErrorCode): { message: string, status: number } {
  return { message: ERROR_MESSAGES[code], status: ERROR_STATUS[code] }
}

export class ValidationError extends DomainError {
  constructor(champs: Record<string, string[] | undefined>, message: string = ERROR_MESSAGES.VALIDATION) {
    super('VALIDATION', message, ERROR_STATUS.VALIDATION, { champs })
  }
}

export class NotFoundError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 404, data)
  }
}

export class ConflictError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 409, data)
  }
}

export class UnprocessableError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 422, data)
  }
}

export class ForbiddenError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 403, data)
  }
}

export class BadRequestError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 400, data)
  }
}

export class LengthRequiredError extends DomainError {
  constructor() {
    super('TAILLE_REQUISE', ERROR_MESSAGES.TAILLE_REQUISE, 411)
  }
}

export class PayloadTooLargeError extends DomainError {
  constructor() {
    super('FICHIER_TROP_LOURD', ERROR_MESSAGES.FICHIER_TROP_LOURD, 413)
  }
}

export class UnsupportedMediaTypeError extends DomainError {
  constructor() {
    super('TYPE_NON_SUPPORTE', ERROR_MESSAGES.TYPE_NON_SUPPORTE, 415)
  }
}

/** 401 : appelant non authentifié par signature (webhooks). Le message reste minimal. */
export class UnauthorizedError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 401, data)
  }
}

/** 413 avec un code métier (le `PayloadTooLargeError` historique est réservé aux fichiers). */
export class ContentTooLargeError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 413, data)
  }
}

export class TooManyRequestsError extends DomainError {
  constructor(public readonly retryAfter: number) {
    super('TROP_DE_REQUETES', ERROR_MESSAGES.TROP_DE_REQUETES, 429, { retryAfter })
  }
}

export class GoneError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 410, data)
  }
}

export class ServiceUnavailableError extends DomainError {
  constructor(code: ErrorCode, data?: ErrorExtra) {
    super(code, fromCode(code).message, 503, data)
  }
}
