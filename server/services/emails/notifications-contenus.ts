import { MARQUE } from '../../../shared/brand'
import {
  DESABONNEMENT_API_CHEMIN,
  DESABONNEMENT_PAGE_CHEMIN,
  LIST_UNSUBSCRIBE_POST_VALEUR,
  RAPPEL_JOURNEE_MAX_LIGNES,
  RESUME_JOUR_ISO,
} from '../../../shared/notifications'
import { DEVISES_EXPOSANT } from '../../../shared/paiements'
import { ABONNEMENT_CHEMIN, ABONNEMENT_GRACE_JOURS } from '../../../shared/plans'
import { schemaJetonDesabonnement } from '../../../shared/schemas/notifications'
import { rendreEmail, urlEmail } from './gabarit'
import type { DocumentEmail, ElementEmail, LignePied } from './gabarit'
import type { EmailMessage } from './transport'

// S9 (docs/specs/S9-notifications.md §5) : contenus des e-mails planifiés. Tous sont rendus par le gabarit
// (HTML + texte du MÊME document, aucune ressource distante donc aucun pixel de suivi). Module feuille :
// `contenus.ts` l'importe, jamais l'inverse.
// Règles : toute valeur saisie passe par `singleLine` ; minimisation (#100) : ni e-mail, ni
// téléphone, ni motif ; chaque message se termine par la phrase « Vous recevez… ».
// Exception (A2) : les e-mails d'administration au titulaire sont rendus par le gabarit (HTML + texte) et portent
// le motif saisi par l'administrateur.

const LOCALE = 'fr-FR'
const PREMIER_DU_MOIS = '1'
const PREMIER_DU_MOIS_ECRIT = '1er'
/** Décimales d'une devise absente de `DEVISES_EXPOSANT` (usage ISO 4217 courant). */
const EXPOSANT_DEVISE_DEFAUT = 2
const BASE_DECIMALE = 10
/** Espaces insécables (dont l'espace fine d'Intl `fr-FR`) remplacés par une espace simple dans un e-mail texte. */
const ESPACES_INSECABLES = /[\u00A0\u202F]/g
/** Libellé d'une devise dans un montant écrit ; sans entrée, le code ISO. */
const LIBELLES_DEVISE: Readonly<Record<string, string>> = { XAF: 'FCFA', XOF: 'FCFA' }
const PERIODE_MOIS_UNITE = 'mois'
const JOURS_ISO = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const
/** Rappel « masqué mais conservé » : même phrase pour le constat de fin d'essai (E1) et de fin d'abonnement payé (R1). */
const TEXTE_MASQUE_CONSERVE =
  "Ce qui dépasse les limites du plan gratuit n'est plus visible sur votre vitrine, mais rien n'est supprimé : vos services, réalisations et témoignages restent enregistrés et réapparaissent dès que vous passez au plan payant."
/** Retour au plan gratuit : mêmes mots pour les trois cas (lendemain, grâce d'un jour, grâce de plusieurs jours). */
const TEXTE_RIEN_SUPPRIME =
  "Rien n'est supprimé : vos services, réalisations et témoignages restent enregistrés et réapparaissent dès le renouvellement."

/** Textes réglables (vouvoiement chaleureux). Les gabarits à trous sont des fonctions. */
export const TEXTES_NOTIFICATIONS = {
  signatureMarque: MARQUE.signature,
  bonjourSansNom: 'Bonjour,',
  pied: {
    journee: "Vous recevez cet e-mail parce que vous avez des rendez-vous aujourd'hui.",
    resume: (jour: string) => `Vous recevez ce résumé chaque ${jour} parce qu'il est activé dans votre compte.`,
    rappelVisiteur: (professionnel: string) =>
      `Vous recevez ce rappel parce que vous l'avez demandé en réservant sur la vitrine de ${professionnel}. C'est le seul rappel prévu pour ce rendez-vous.`,
    // Même phrase pour la journée et le résumé : un seul libellé de désabonnement dans tous les e-mails planifiés.
    desabonnement: (url: string) => `Ne plus recevoir cet e-mail, en un clic : ${url}`,
    // E1 : les e-mails d'essai disent ce qu'on ne recevra plus (conseils ET résumé : même préférence `email_hebdo`).
    desabonnementEssai: (url: string) => `Ne plus recevoir nos conseils et le résumé de la semaine, en un clic : ${url}`,
    gerer: (url: string) => `Gérer vos e-mails : ${url}`,
  },
  journee: {
    cloture: 'Belle journée,',
    detail: (url: string) => `Le détail est dans votre agenda : ${url}`,
    action: 'Ouvrir mon agenda',
    surplus: (n: number) => `… et ${n} ${n > 1 ? 'autres' : 'autre'}.`,
    aConfirmer: ' (à confirmer)',
  },
  resume: {
    cloture: 'Bonne semaine,',
    studio: (url: string) => `Retrouvez tout dans votre studio : ${url}`,
    action: 'Ouvrir mon studio',
    objetIdee: 'Une idée pour votre vitrine cette semaine',
    introIdee: "Votre vitrine n'a pas reçu de réservation ni de message cette semaine. Une seule idée pour la faire connaître :",
  },
  // S10 #122 : rappels d'échéance. Aucun prix : ils s'affichent dans le studio, depuis la configuration.
  abonnementRappel: {
    // A3 : un rappel MANUEL dit le nombre réel de jours (« demain » pour 1) ; les rappels planifiés (7, 3, 0) sont inchangés.
    objet: (jours: number) =>
      jours === 0
        ? "Votre abonnement se termine aujourd'hui"
        : jours === 1 ? 'Votre abonnement se termine demain' : `Votre abonnement se termine dans ${jours} jours`,
    intro: (jours: number, date: string) =>
      jours === 0
        ? `Aujourd'hui est le dernier jour de votre abonnement ${MARQUE.nom} (jusqu'au ${date} inclus).`
        : `Votre abonnement ${MARQUE.nom} est actif jusqu'au ${date} inclus.`,
    sansRenouvellementAuto: "Il ne se renouvelle pas automatiquement : rien n'est prélevé sans votre accord.",
    invitation: 'Pour le prolonger, renouvelez-le depuis votre studio :',
    action: 'Renouveler mon abonnement',
    // R1 D8 : « 0 jours » et « 1 jours » corrigés (sans grâce : retour au plan gratuit dès le lendemain ; un jour : singulier).
    grace: (jours: number) => {
      const periode = jours === 0
        ? 'Si vous ne le renouvelez pas, votre vitrine revient au plan gratuit dès le lendemain.'
        : `Si vous ne le renouvelez pas, vous gardez tout pendant une période de grâce ${jours === 1 ? "d'un jour" : `de ${jours} jours`}, puis votre vitrine revient au plan gratuit.`
      return `${periode} ${TEXTE_RIEN_SUPPRIME}`
    },
    cloture: 'À bientôt,',
    pied: "Vous recevez cet e-mail parce que votre vitrine a un abonnement payant qui arrive à échéance. C'est un message de service : il ne peut pas être désactivé.",
    // E1 (D9) : variante pour un essai gratuit. Retour au plan gratuit ; JAMAIS de période de grâce (un essai dure ce
    // qu'il dure).
    essai: {
      objet: (jours: number) =>
        jours === 0
          ? "Votre essai se termine aujourd'hui"
          : jours === 1 ? 'Votre essai se termine demain' : `Votre essai se termine dans ${jours} jours`,
      preheader: 'Votre vitrine revient au plan gratuit à la fin de l’essai.',
      intro: (jours: number, date: string) =>
        jours === 0
          ? `Aujourd'hui est le dernier jour de votre essai gratuit ${MARQUE.nom} (jusqu'au ${date} inclus).`
          : `Votre essai gratuit ${MARQUE.nom} est actif jusqu'au ${date} inclus.`,
      retourGratuit:
        "Ensuite, votre vitrine revient au plan gratuit. Rien n'est supprimé : vos services, réalisations et témoignages restent enregistrés et réapparaissent dès que vous passez au plan payant.",
      sansPrelevement: "Rien n'est prélevé sans votre accord.",
      invitation: 'Pour garder le plan payant, choisissez votre période depuis votre studio :',
      action: 'Garder le plan payant',
      pied: "Vous recevez cet e-mail parce que votre essai gratuit arrive à son terme. C'est un message de service : il ne peut pas être désactivé.",
    },
  },
  // E1 : constat de fin d'essai. E-mail de service (transactionnel) : ni désabonnement ni List-Unsubscribe.
  essaiConstat: {
    objet: 'Votre essai gratuit est terminé',
    preheader: 'Votre vitrine est revenue au plan gratuit. Rien n’est supprimé.',
    intro: (date: string) => `Votre essai gratuit ${MARQUE.nom} s'est terminé le ${date}.`,
    retourGratuit: 'Votre vitrine est revenue au plan gratuit.',
    masque: TEXTE_MASQUE_CONSERVE,
    sansPrelevement: "Rien n'est prélevé sans votre accord.",
    invitation: 'Pour retrouver le plan payant, choisissez votre période depuis votre studio :',
    action: 'Voir mon abonnement',
    cloture: 'À bientôt,',
    pied: "Vous recevez cet e-mail parce que votre essai gratuit est terminé. C'est un message de service : il ne peut pas être désactivé.",
  },
  // R1 : rappels PENDANT la grâce (J+n). Messages de service (transactionnels) : ni désabonnement ni List-Unsubscribe.
  // Aucun montant : le prix s'affiche dans le studio.
  abonnementGrace: {
    objet: 'Votre abonnement est arrivé à échéance',
    objetDernierJour: 'Dernier jour de votre période de grâce',
    preheader: 'Votre vitrine garde tout jusqu’à la fin de la période de grâce.',
    intro: (dateFinPayee: string, dateFinGrace: string) =>
      `Votre abonnement ${MARQUE.nom} s'est terminé le ${dateFinPayee}. Votre vitrine garde tout ce qu'elle propose jusqu'au ${dateFinGrace} inclus : c'est votre période de grâce.`,
    introDernierJour: "Aujourd'hui est le dernier jour de votre période de grâce. Demain, votre vitrine reviendra au plan gratuit.",
    conserve:
      "Rien n'est supprimé : ce qui dépasse les limites du plan gratuit ne sera plus visible sur votre vitrine, mais vos services, réalisations et témoignages restent enregistrés et réapparaissent dès le renouvellement.",
    sansPrelevement: "Rien n'est prélevé sans votre accord.",
    invitation: "Pour garder votre vitrine telle qu'elle est, renouvelez votre abonnement depuis votre studio :",
    action: 'Renouveler mon abonnement',
    cloture: 'À bientôt,',
    pied: "Vous recevez cet e-mail parce que l'abonnement payant de votre vitrine est arrivé à échéance. C'est un message de service : il ne peut pas être désactivé.",
    // Accès au plan payant OFFERT (origines `offert` et `admin`) : jamais « abonnement payant ». Mêmes autres phrases.
    offert: {
      objet: 'Votre accès au plan payant est arrivé à son terme',
      intro: (dateFinOfferte: string, dateFinGrace: string) =>
        `L'accès au plan payant qui vous avait été offert s'est terminé le ${dateFinOfferte}. Votre vitrine garde tout ce qu'elle propose jusqu'au ${dateFinGrace} inclus : c'est votre période de grâce.`,
      conserve:
        "Rien n'est supprimé : ce qui dépasse les limites du plan gratuit ne sera plus visible sur votre vitrine, mais vos services, réalisations et témoignages restent enregistrés et réapparaissent dès que vous passez au plan payant.",
      invitation: "Pour garder votre vitrine telle qu'elle est, choisissez le plan payant depuis votre studio :",
      action: 'Choisir le plan payant',
      pied: "Vous recevez cet e-mail parce que l'accès au plan payant de votre vitrine, qui vous avait été offert, est arrivé à son terme. C'est un message de service : il ne peut pas être désactivé.",
    },
  },
  // R1 : constat de fin d'abonnement payé (lendemain de la fin de la grâce, 9 h locale). Message de service.
  abonnementConstat: {
    objet: 'Votre abonnement est terminé',
    preheader: 'Votre vitrine est revenue au plan gratuit. Rien n’est supprimé.',
    intro: (dateFinGrace: string) => `Votre période de grâce s'est terminée le ${dateFinGrace} : votre abonnement ${MARQUE.nom} est terminé.`,
    // Sans grâce (`abonnement.grace_jours = 0`) : parler d'une période de grâce serait faux.
    introSansGrace: (dateFinPayee: string) => `Votre abonnement ${MARQUE.nom} s'est terminé le ${dateFinPayee}.`,
    retourGratuit: 'Votre vitrine est revenue au plan gratuit. Elle reste en ligne.',
    masque: TEXTE_MASQUE_CONSERVE,
    sansPrelevement: "Rien n'est prélevé sans votre accord.",
    invitation: 'Pour retrouver le plan payant, choisissez votre période depuis votre studio :',
    action: 'Renouveler mon abonnement',
    cloture: 'À bientôt,',
    pied: "Vous recevez cet e-mail parce que l'abonnement payant de votre vitrine est terminé. C'est un message de service : il ne peut pas être désactivé.",
    // Accès au plan payant OFFERT (origines `offert` et `admin`).
    offert: {
      objet: 'Votre accès au plan payant est terminé',
      intro: (dateFinGrace: string) =>
        `Votre période de grâce s'est terminée le ${dateFinGrace} : l'accès au plan payant qui vous avait été offert est terminé.`,
      introSansGrace: (dateFinOfferte: string) => `L'accès au plan payant qui vous avait été offert s'est terminé le ${dateFinOfferte}.`,
      action: 'Choisir le plan payant',
      pied: "Vous recevez cet e-mail parce que l'accès au plan payant de votre vitrine, qui vous avait été offert, est terminé. C'est un message de service : il ne peut pas être désactivé.",
    },
  },
  // E1 (D8) : relances de l'essai gratuit. Catégorie `relationnel` : chaque message porte un lien de désabonnement
  // (préférence `email_hebdo`) et l'en-tête List-Unsubscribe.
  essaiRelance: {
    cloture: 'À bientôt,',
    pied: 'Vous recevez cet e-mail parce que votre essai gratuit est en cours.',
    services: {
      objet: 'Ajoutez vos services à votre vitrine',
      preheader: 'Quelques minutes suffisent pour présenter ce que vous proposez.',
      intro: "Votre essai gratuit est en cours : c'est le bon moment pour présenter ce que vous proposez.",
      detail: 'Ajoutez vos services avec un titre, un tarif et une durée : vos visiteurs sauront tout de suite ce qu’ils peuvent vous demander, et pourront vous contacter ou réserver.',
      action: 'Compléter ma vitrine',
    },
    statistiques: {
      objet: 'Votre vitrine cette semaine',
      preheader: 'Visites et clics depuis la création de votre vitrine.',
      intro: 'Voici ce que votre vitrine a reçu depuis sa création :',
      visites: 'Visites',
      clics: 'Clics sur vos liens',
      partager: 'Partagez votre adresse pour recevoir vos premières visites.',
      fin: (date: string) => `Votre essai se termine le ${date}.`,
      action: 'Ouvrir mon studio',
    },
  },
  // S10 #123 : reçu. Ce n'est pas une facture (la mention est obligatoire).
  paiementConfirme: {
    objet: 'Votre paiement est confirmé',
    intro: (date: string | null) =>
      date === null
        ? 'Merci, nous avons bien reçu votre paiement.'
        : `Merci, nous avons bien reçu votre paiement. Votre abonnement est actif jusqu'au ${date} inclus.`,
    preheader: 'Votre abonnement est à jour. Ce récapitulatif n’est pas une facture.',
    // Libellés du récapitulatif : le rendu texte les écrit « libellé : valeur ».
    libelles: {
      montant: 'Montant',
      periode: 'Période',
      moyen: 'Moyen de paiement',
      numero: 'Numéro',
      reference: 'Référence',
      referenceFournisseur: "Référence de l'opérateur",
      echeance: 'Nouvelle échéance',
    },
    moyenInconnu: 'Paiement en ligne',
    echeance: (date: string) => `jusqu'au ${date} inclus`,
    action: 'Voir mon abonnement',
    pasUneFacture: "Ce récapitulatif n'est pas une facture.",
    cloture: 'À bientôt,',
    pied: `Vous recevez cet e-mail parce qu'un paiement a été effectué pour votre abonnement ${MARQUE.nom}. C'est un message de service : il ne peut pas être désactivé.`,
  },
  // A2 (D-A2-14) : e-mails de l'administration au titulaire du compte. Vouvoiement, courts. Le motif est celui que
  // l'administrateur a saisi (D-A2-13) : il ne contient jamais de donnée de visiteur. Messages de service.
  adminCompte: {
    pied: "C'est un message de service concernant votre compte : il ne peut pas être désactivé.",
    contact: "Si vous pensez qu'il s'agit d'une erreur, répondez à cet e-mail.",
    cloture: 'Cordialement,',
    suspendu: {
      objet: `Votre compte ${MARQUE.nom} est suspendu`,
      preheader: 'Votre vitrine n’est plus visible et la connexion est suspendue.',
      intro: `Votre compte ${MARQUE.nom} a été suspendu. Votre vitrine n'est plus visible et vous ne pouvez plus vous connecter.`,
      motif: (valeur: string) => `Motif : ${valeur}`,
    },
    reactive: {
      objet: `Votre compte ${MARQUE.nom} est de nouveau actif`,
      preheader: 'Vous pouvez vous reconnecter.',
      intro: `Votre compte ${MARQUE.nom} est de nouveau actif. Vous pouvez vous reconnecter, et votre vitrine est de nouveau visible si elle était publiée.`,
      action: 'Me connecter',
    },
    joursOfferts: {
      objet: (jours: number) => `${jours} ${jours > 1 ? 'jours offerts' : 'jour offert'} sur votre abonnement`,
      preheader: 'Un geste de notre équipe.',
      intro: (jours: number) =>
        `Nous vous offrons ${jours} ${jours > 1 ? 'jours' : 'jour'} d'abonnement ${MARQUE.nom}.`,
      echeance: (date: string) => `Votre abonnement est actif jusqu'au ${date} inclus.`,
    },
    depubliee: {
      objet: 'Votre vitrine n’est plus publiée',
      preheader: 'Votre vitrine a été retirée de la publication.',
      intro: "Notre équipe a retiré votre vitrine de la publication : elle n'est plus visible du public. Vos informations sont conservées.",
      motif: (valeur: string) => `Motif : ${valeur}`,
    },
  },
} as const

/** Étape de la vitrine ou suggestion par défaut, telle que le résumé la présente. */
export interface SuggestionResume {
  titre: string
  texte: string
  /** Page du studio ; `null` : l'action ouvre un panneau (partager), le lien mène au studio. */
  chemin: string | null
}

export interface RendezVousJournee {
  debut: Date
  service: string
  visiteur: string
  /** `en_attente` : suffixe « (à confirmer) ». */
  statut: string
}

export interface CompteursResume {
  reservations: number
  demandes: number
  messages: number
  /** Rendez-vous confirmés de la semaine qui commence. */
  rendezVousSemaine: number
  /** `null` tant que le suivi n'existe pas (S11) : la ligne est omise. */
  visites: number | null
  clics: number | null
}

interface UtilisateurEmailBase {
  outboxId: string
  generatedAt: Date
  destinataire: string
  prenom: string
  /** Fuseau du destinataire (`users.fuseau`). */
  fuseau: string
  siteUrl: string
  /** Jeton signé du désabonnement (fonction `signUnsubscribeToken`, injectée par l'appelant). */
  jetonDesabonnement: string
}

export interface RappelJourneeContent extends UtilisateurEmailBase {
  type: 'utilisateur_rappel_journee'
  /** Un instant quelconque de la journée locale concernée. */
  jour: Date
  rendezVous: readonly RendezVousJournee[]
}

export interface ResumeHebdoContent extends UtilisateurEmailBase {
  type: 'utilisateur_resume_hebdo'
  /** `[debut, fin)` : minuit local du premier jour, minuit local du lundi. */
  periode: { debut: Date, fin: Date }
  compteurs: CompteursResume
  suggestion: SuggestionResume
}

export type UtilisateurEmailContent = RappelJourneeContent | ResumeHebdoContent

/** E1 (D8) : relances de l'essai. Rattachées à l'abonnement (`entite_type = 'abonnement'`) mais avec désabonnement. */
interface EssaiRelanceBase extends UtilisateurEmailBase {
  /** Fin d'essai EXCLUSIVE (`abonnements.expire_le`) : « Votre essai se termine le {dernier jour inclus} ». */
  expireLe: Date
}

export interface EssaiServicesContent extends EssaiRelanceBase {
  type: 'abonnement_essai_services'
}

export interface EssaiStatistiquesContent extends EssaiRelanceBase {
  type: 'abonnement_essai_statistiques'
  /** Visites et clics depuis la création de la vitrine. */
  visites: number
  clics: number
}

export type EssaiRelanceContent = EssaiServicesContent | EssaiStatistiquesContent

/** Socle des e-mails de service de l'abonnement (S10) : transactionnels, donc ni jeton ni List-Unsubscribe. */
interface AbonnementEmailBase {
  outboxId: string
  generatedAt: Date
  destinataire: string
  prenom: string
  /** Fuseau du destinataire (`users.fuseau`), déjà validé par l'appelant. */
  fuseau: string
  siteUrl: string
}

export interface AbonnementRappelContent extends AbonnementEmailBase {
  type: 'abonnement_rappel'
  /** Rappel J-7, J-3 ou J0 (lu dans l'occurrence). */
  /** Jours restants (planifié : 7, 3 ou 0 ; manuel : le nombre réel, calculé à l'envoi). */
  jours: number
  /** Échéance EXCLUSIVE (minuit local suivant le dernier jour payé). */
  expireLe: Date
  /** Période à présélectionner dans le lien de renouvellement (dernière période payée). */
  periodeMois: number
  /** Durée de la grâce (réglage `abonnement.grace_jours`, lu par l'appelant) ; défaut : la constante du code. */
  graceJours?: number
  /**
   * E1 (D9) : l'abonnement est un essai (`origine = 'essai'`). Objet et corps « essai », retour au plan gratuit, aucune
   * mention de grâce ; rendu en HTML ET en texte. Absent ou `false` : texte inchangé (non-régression).
   */
  essai?: boolean
}

export interface PaiementConfirmeContent extends AbonnementEmailBase {
  type: 'paiement_confirme'
  /** Identifiant du paiement chez jesuis.pro. */
  reference: string
  /** Référence de l'opérateur, si elle est connue. */
  referenceFournisseur: string | null
  /** Unité mineure de la devise (entier). */
  montant: number
  devise: string
  periodeMois: number
  /** Libellé du moyen (« MTN MoMo ») ; `null` : moyen absent du catalogue. */
  moyenLibelle: string | null
  /** Numéro DÉJÀ masqué (`+237 6•• ••• •89`) : le numéro complet n'existe nulle part. */
  telephoneMasque: string | null
  /** Échéance exclusive après application du paiement ; `null` si non renseignée. */
  nouvelleEcheance: Date | null
}

/** E1 : constat de fin d'essai (e-mail de service). `expireLe` : fin d'essai EXCLUSIVE ; le dernier jour inclus est écrit. */
export interface EssaiConstatContent extends AbonnementEmailBase {
  type: 'abonnement_essai_constat'
  expireLe: Date
  /** Période présélectionnée dans le lien vers l'abonnement (la plus courte : un essai n'a pas de dernière période payée). */
  periodeMois: number
}

/** R1 : rappel pendant la grâce (J+1, J+4, dernier jour). `expireLe` et `graceJusquau` sont EXCLUSIFS. */
export interface AbonnementGraceRappelContent extends AbonnementEmailBase {
  type: 'abonnement_grace_rappel'
  /** Fin de la période payée (EXCLUSIVE) : « Votre abonnement s'est terminé le {dernier jour payé} ». */
  expireLe: Date
  /** Fin de la période de grâce (EXCLUSIVE) : « jusqu'au {dernier jour de grâce} inclus ». */
  graceJusquau: Date
  /** Vrai pour le dernier jour de grâce (calculé à l'envoi : `n === grace_jours` courant). */
  dernierJour: boolean
  /** Période présélectionnée dans le lien de renouvellement (dernière période payée). */
  periodeMois: number
  /** Accès OFFERT (`origine` `offert` ou `admin`) : textes sans « abonnement payant ». Absent : abonnement payé. */
  offert?: boolean
}

/** R1 : constat de fin d'abonnement payé (vitrine revenue au plan gratuit). */
export interface AbonnementConstatContent extends AbonnementEmailBase {
  type: 'abonnement_constat'
  /** Fin de la période de grâce (EXCLUSIVE) : « Votre période de grâce s'est terminée le {dernier jour de grâce} ». */
  graceJusquau: Date
  periodeMois: number
  /** `abonnement.grace_jours = 0` : pas de période de grâce à nommer, la phrase d'introduction parle de la fin payée. */
  sansGrace?: boolean
  /** Accès OFFERT (`origine` `offert` ou `admin`) : textes sans « abonnement payant ». Absent : abonnement payé. */
  offert?: boolean
}

export type AbonnementEmailContent =
  | AbonnementRappelContent
  | PaiementConfirmeContent
  | EssaiConstatContent
  | AbonnementGraceRappelContent
  | AbonnementConstatContent

/** Socle des e-mails d'administration (A2) : `entite_type = 'utilisateur'`, l'occurrence est le numéro de journal. */
interface AdminCompteEmailBase {
  outboxId: string
  generatedAt: Date
  destinataire: string
  prenom: string
  /** Fuseau du destinataire (`users.fuseau`), déjà validé par l'appelant. */
  fuseau: string
  siteUrl: string
}

export interface UtilisateurSuspenduContent extends AdminCompteEmailBase {
  type: 'utilisateur_suspendu'
  motif: string
}

export interface UtilisateurReactiveContent extends AdminCompteEmailBase {
  type: 'utilisateur_reactive'
}

export interface UtilisateurJoursOffertsContent extends AdminCompteEmailBase {
  type: 'utilisateur_jours_offerts'
  jours: number
  /** Échéance EXCLUSIVE après les jours offerts. */
  expireLe: Date
}

export interface UtilisateurDepublieeContent extends AdminCompteEmailBase {
  type: 'utilisateur_depubliee'
  motif: string
}

export type AdminCompteEmailContent =
  | UtilisateurSuspenduContent
  | UtilisateurReactiveContent
  | UtilisateurJoursOffertsContent
  | UtilisateurDepublieeContent

// Défense en profondeur : une valeur saisie et placée dans l'objet ou sur une ligne d'un e-mail ne
// peut contenir ni saut de ligne ni caractère de contrôle (injection d'en-têtes ou de lignes).
export function singleLine(value: string): string {
  return value.replaceAll(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim()
}

function pluriel(n: number, singulier: string, plurielForme: string): string {
  return `${n} ${n > 1 ? plurielForme : singulier}`
}

export function joinUrl(siteUrl: string, chemin: string): string {
  return `${siteUrl.replace(/\/+$/, '')}${chemin}`
}

type PartiesDate = Record<string, string>

function parties(date: Date, fuseau: string): PartiesDate {
  const formateur = new Intl.DateTimeFormat(LOCALE, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: fuseau,
  })
  const resultat: PartiesDate = {}
  for (const partie of formateur.formatToParts(date)) resultat[partie.type] = partie.value
  return resultat
}

function jourDuMois(valeur: string | undefined): string {
  return valeur === PREMIER_DU_MOIS ? PREMIER_DU_MOIS_ECRIT : (valeur ?? '')
}

/** « mardi 10 novembre » (« 1er » pour le premier du mois), dans le fuseau donné. */
export function formatJour(date: Date, fuseau: string): string {
  const p = parties(date, fuseau)
  return `${p.weekday} ${jourDuMois(p.day)} ${p.month}`
}

/** « jeudi 12 novembre 2026 à 10:00 », dans le fuseau donné. */
export function formatJourComplet(date: Date, fuseau: string): string {
  const p = parties(date, fuseau)
  return `${p.weekday} ${jourDuMois(p.day)} ${p.month} ${p.year} à ${p.hour}:${p.minute}`
}

/** « 09:00 », dans le fuseau donné. */
export function formatHeure(date: Date, fuseau: string): string {
  const p = parties(date, fuseau)
  return `${p.hour}:${p.minute}`
}

function salutation(prenom: string): string {
  const nom = singleLine(prenom)
  return nom ? `Bonjour ${nom},` : TEXTES_NOTIFICATIONS.bonjourSansNom
}

/** Ce dont un e-mail à désabonnement a besoin : le jeton signé et l'origine du site. */
interface AvecJeton {
  jetonDesabonnement: string
  siteUrl: string
}

function jetonSur(content: AvecJeton): string {
  // Le jeton part dans une URL ET dans un en-tête : on refuse tout ce qui n'a pas la forme exacte.
  const verdict = schemaJetonDesabonnement.safeParse(content.jetonDesabonnement)
  if (!verdict.success) throw new Error('JETON_DESABONNEMENT_INVALIDE')
  return verdict.data
}

function entetesDesabonnement(content: AvecJeton, jeton: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${joinUrl(content.siteUrl, DESABONNEMENT_API_CHEMIN)}?jeton=${jeton}>`,
    'List-Unsubscribe-Post': LIST_UNSUBSCRIBE_POST_VALEUR,
  }
}

function lienDesabonnement(content: AvecJeton, jeton: string): string {
  return `${joinUrl(content.siteUrl, DESABONNEMENT_PAGE_CHEMIN)}?jeton=${jeton}`
}

/** Une ligne de la liste (sans puce : le gabarit l'ajoute) ; service et visiteur sont échappés par le rendu HTML. */
function ligneRendezVous(rdv: RendezVousJournee, fuseau: string): string {
  const suffixe = rdv.statut === 'en_attente' ? TEXTES_NOTIFICATIONS.journee.aConfirmer : ''
  return `${formatHeure(rdv.debut, fuseau)} — ${singleLine(rdv.service)} — ${singleLine(rdv.visiteur)}${suffixe}`
}

/** Pied des e-mails relationnels : raison, désabonnement en un clic (lien + en-têtes), gestion des e-mails. */
function piedRelationnel(
  content: AvecJeton,
  jeton: string,
  raison: string,
  libelleDesabonnement: (url: string) => string,
): LignePied[] {
  const urlDesabonnement = lienDesabonnement(content, jeton)
  const urlGerer = urlEmail(content.siteUrl, '/studio/compte')
  return [
    { texte: raison },
    { texte: libelleDesabonnement(urlDesabonnement), url: urlDesabonnement },
    { texte: TEXTES_NOTIFICATIONS.pied.gerer(urlGerer), url: urlGerer },
  ]
}

function introJournee(total: number, aConfirmer: number): string {
  const dont = aConfirmer > 0 ? `, dont ${aConfirmer} à confirmer` : ''
  return `Voici votre journée : ${total} rendez-vous${dont}.`
}

export function buildRappelJourneeEmail(content: RappelJourneeContent): EmailMessage {
  const jeton = jetonSur(content)
  const { journee, pied: textesPied } = TEXTES_NOTIFICATIONS
  const tries = [...content.rendezVous].sort((a, b) => a.debut.getTime() - b.debut.getTime())
  const aConfirmer = tries.filter((rdv) => rdv.statut === 'en_attente').length
  const detailles = tries.slice(0, RAPPEL_JOURNEE_MAX_LIGNES)
  const surplus = tries.length - detailles.length
  const jour = formatJour(content.jour, content.fuseau)
  const intro = introJournee(tries.length, aConfirmer)
  const urlAgenda = urlEmail(content.siteUrl, '/studio/agenda')
  const { subject, text, html } = rendreEmail({
    objet: tries.length === 1 ? `Votre rendez-vous du ${jour}` : `Vos rendez-vous du ${jour}`,
    preheader: intro,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements: [
      { type: 'paragraphe', texte: intro },
      { type: 'liste', lignes: detailles.map((rdv) => ligneRendezVous(rdv, content.fuseau)) },
      ...(surplus > 0 ? [{ type: 'paragraphe', texte: journee.surplus(surplus) } as const] : []),
      { type: 'bouton', libelle: journee.action, url: urlAgenda, lignesTexte: [journee.detail(urlAgenda)] },
    ],
    cloture: journee.cloture,
    pied: piedRelationnel(content, jeton, textesPied.journee, textesPied.desabonnement),
  })
  return { to: content.destinataire, subject, text, html, attachments: [], headers: entetesDesabonnement(content, jeton) }
}

function objetResume(compteurs: CompteursResume): string {
  const termes = [
    ...(compteurs.reservations > 0 ? [pluriel(compteurs.reservations, 'réservation', 'réservations')] : []),
    ...(compteurs.demandes > 0 ? [pluriel(compteurs.demandes, 'demande', 'demandes')] : []),
    ...(compteurs.messages > 0 ? [pluriel(compteurs.messages, 'message', 'messages')] : []),
  ]
  return `Votre semaine : ${termes.join(', ')}`
}

/** Compteurs sans puce (le gabarit l'ajoute) ; visites et clics absents tant que le suivi ne les fournit pas. */
function lignesCompteurs(compteurs: CompteursResume): string[] {
  return [
    `Réservations reçues : ${compteurs.reservations}`,
    `Demandes reçues : ${compteurs.demandes}`,
    `Messages reçus : ${compteurs.messages}`,
    ...(compteurs.visites === null ? [] : [`Visites : ${compteurs.visites}`]),
    ...(compteurs.clics === null ? [] : [`Clics sur vos liens : ${compteurs.clics}`]),
  ]
}

function phraseRendezVousSemaine(n: number): string | null {
  if (n <= 0) return null
  const forme = n > 1 ? `${n} rendez-vous sont prévus` : '1 rendez-vous est prévu'
  return `Cette semaine, ${forme}.`
}

function libellePeriode(periode: { debut: Date, fin: Date }, fuseau: string): string {
  // Dernier jour = le jour local du dernier instant de la période (fin exclue).
  const dernierInstant = new Date(periode.fin.getTime() - 1)
  return `du ${formatJour(periode.debut, fuseau)} au ${formatJour(dernierInstant, fuseau)}`
}

export function buildResumeHebdoEmail(content: ResumeHebdoContent): EmailMessage {
  const jeton = jetonSur(content)
  const { resume, pied: textesPied } = TEXTES_NOTIFICATIONS
  const { compteurs } = content
  const avecActivite = compteurs.reservations + compteurs.demandes + compteurs.messages > 0
  const piedResume = piedRelationnel(
    content,
    jeton,
    textesPied.resume(JOURS_ISO[RESUME_JOUR_ISO - 1] ?? ''),
    textesPied.desabonnement,
  )
  const urlStudio = urlEmail(content.siteUrl, '/studio')
  const intro = avecActivite
    ? `Voici l'activité de votre vitrine ${libellePeriode(content.periode, content.fuseau)} :`
    : resume.introIdee
  const elements: ElementEmail[] = avecActivite
    ? [
        { type: 'paragraphe', texte: intro },
        { type: 'liste', lignes: lignesCompteurs(compteurs) },
        ...elementRendezVousSemaine(compteurs.rendezVousSemaine),
        { type: 'bouton', libelle: resume.action, url: urlStudio, lignesTexte: [resume.studio(urlStudio)] },
      ]
    : elementsSuggestion(content, intro)
  const { subject, text, html } = rendreEmail({
    objet: avecActivite ? objetResume(compteurs) : resume.objetIdee,
    preheader: intro,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements,
    cloture: resume.cloture,
    pied: piedResume,
  })
  return { to: content.destinataire, subject, text, html, attachments: [], headers: entetesDesabonnement(content, jeton) }
}

function elementRendezVousSemaine(n: number): ElementEmail[] {
  const phrase = phraseRendezVousSemaine(n)
  return phrase === null ? [] : [{ type: 'paragraphe', texte: phrase }]
}

/** Semaine sans activité : une seule suggestion (titre, texte, lien vers sa page ou vers le studio). */
function elementsSuggestion(content: ResumeHebdoContent, intro: string): ElementEmail[] {
  const { suggestion } = content
  const titre = singleLine(suggestion.titre)
  const texte = singleLine(suggestion.texte)
  const url = urlEmail(content.siteUrl, suggestion.chemin ?? '/studio')
  return [
    { type: 'paragraphe', texte: intro },
    { type: 'titre', texte: titre },
    { type: 'encadre', texte, lignesTexte: [titre, texte] },
    { type: 'bouton', libelle: TEXTES_NOTIFICATIONS.resume.action, url, lignesTexte: [url] },
  ]
}

export function buildUtilisateurEmail(content: UtilisateurEmailContent): EmailMessage {
  return content.type === 'utilisateur_rappel_journee' ? buildRappelJourneeEmail(content) : buildResumeHebdoEmail(content)
}

// --- S10 : abonnement (rappels d'échéance et reçu de paiement) ---

/** « 3 décembre 2026 » (« 1er » pour le premier du mois), dans le fuseau donné. */
export function formatDateLongue(date: Date, fuseau: string): string {
  const p = parties(date, fuseau)
  return `${jourDuMois(p.day)} ${p.month} ${p.year}`
}

/**
 * Dernier jour payé, inclus : `expire_le` est EXCLUSIF (minuit local suivant), donc la date locale de son
 * dernier instant payé. Pour une échéance alignée sur minuit, c'est la date locale de `expire_le − 1 jour`.
 */
export function dernierJourInclus(expireLe: Date, fuseau: string): string {
  return formatDateLongue(new Date(expireLe.getTime() - 1), fuseau)
}

/** « 48 000 FCFA » : entier en unité mineure, décimales selon l'exposant de la devise, espace simple. */
export function formatMontant(montant: number, devise: string): string {
  const exposant = DEVISES_EXPOSANT[devise] ?? EXPOSANT_DEVISE_DEFAUT
  const nombre = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: exposant, maximumFractionDigits: exposant })
    .format(montant / BASE_DECIMALE ** exposant)
  return `${nombre.replaceAll(ESPACES_INSECABLES, ' ')} ${LIBELLES_DEVISE[devise] ?? devise}`
}

/** `{site}/studio/compte?periode=3#abonnement` : l'ancre vient du chemin partagé `ABONNEMENT_CHEMIN`. */
function lienRenouvellement(siteUrl: string, periodeMois: number): string {
  const [chemin = '', ancre] = ABONNEMENT_CHEMIN.split('#')
  return `${joinUrl(siteUrl, chemin)}?periode=${Math.trunc(periodeMois)}${ancre === undefined ? '' : `#${ancre}`}`
}

/** E1 (D9) : rappel de fin d'essai (J-3, J0), HTML et texte. Message de service : pas de List-Unsubscribe. */
function buildEssaiRappelEmail(content: AbonnementRappelContent): EmailMessage {
  const t = TEXTES_NOTIFICATIONS.abonnementRappel.essai
  const date = dernierJourInclus(content.expireLe, content.fuseau)
  const lien = lienRenouvellement(content.siteUrl, content.periodeMois)
  const { subject, text, html } = rendreEmail({
    objet: t.objet(content.jours),
    preheader: t.preheader,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements: [
      { type: 'paragraphe', texte: t.intro(content.jours, date) },
      { type: 'paragraphe', texte: t.retourGratuit },
      { type: 'paragraphe', texte: t.sansPrelevement },
      { type: 'paragraphe', texte: t.invitation },
      { type: 'bouton', libelle: t.action, url: lien, lignesTexte: [`${t.action} : ${lien}`] },
    ],
    cloture: TEXTES_NOTIFICATIONS.abonnementRappel.cloture,
    pied: [{ texte: t.pied }],
  })
  return { to: content.destinataire, subject, text, html, attachments: [] }
}

/** S10 #122 : rappel J-7, J-3 ou J0, HTML et texte. Sans List-Unsubscribe (message de service). Essai : voir ci-dessus. */
export function buildAbonnementRappelEmail(content: AbonnementRappelContent): EmailMessage {
  if (content.essai === true) return buildEssaiRappelEmail(content)
  const t = TEXTES_NOTIFICATIONS.abonnementRappel
  const date = dernierJourInclus(content.expireLe, content.fuseau)
  const lien = lienRenouvellement(content.siteUrl, content.periodeMois)
  const intro = t.intro(content.jours, date)
  const { subject, text, html } = rendreEmail({
    objet: t.objet(content.jours),
    preheader: intro,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements: [
      { type: 'paragraphe', texte: intro },
      { type: 'paragraphe', texte: t.sansRenouvellementAuto },
      { type: 'paragraphe', texte: t.invitation },
      { type: 'bouton', libelle: t.action, url: lien, lignesTexte: [`${t.action} : ${lien}`] },
      { type: 'paragraphe', texte: t.grace(content.graceJours ?? ABONNEMENT_GRACE_JOURS) },
    ],
    cloture: t.cloture,
    pied: [{ texte: t.pied }],
  })
  return { to: content.destinataire, subject, text, html, attachments: [] }
}

/** S10 #123 : reçu, HTML et texte. Ni numéro complet (seul le masque existe), ni mention de facture. Message de service. */
export function buildPaiementConfirmeEmail(content: PaiementConfirmeContent): EmailMessage {
  const t = TEXTES_NOTIFICATIONS.paiementConfirme
  const l = t.libelles
  const echeance = content.nouvelleEcheance === null ? null : dernierJourInclus(content.nouvelleEcheance, content.fuseau)
  const lien = joinUrl(content.siteUrl, ABONNEMENT_CHEMIN)
  const intro = t.intro(echeance)
  const { subject, text, html } = rendreEmail({
    objet: t.objet,
    preheader: t.preheader,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements: [
      { type: 'paragraphe', texte: intro },
      {
        type: 'recapitulatif',
        lignes: [
          { libelle: l.montant, valeur: formatMontant(content.montant, content.devise) },
          { libelle: l.periode, valeur: `${content.periodeMois} ${PERIODE_MOIS_UNITE}` },
          { libelle: l.moyen, valeur: singleLine(content.moyenLibelle ?? t.moyenInconnu) },
          ...(content.telephoneMasque === null ? [] : [{ libelle: l.numero, valeur: singleLine(content.telephoneMasque) }]),
          { libelle: l.reference, valeur: singleLine(content.reference) },
          ...(content.referenceFournisseur === null ? [] : [{ libelle: l.referenceFournisseur, valeur: singleLine(content.referenceFournisseur) }]),
          ...(echeance === null ? [] : [{ libelle: l.echeance, valeur: t.echeance(echeance) }]),
        ],
      },
      { type: 'paragraphe', texte: t.pasUneFacture },
      { type: 'bouton', libelle: t.action, url: lien, lignesTexte: [`${t.action} : ${lien}`] },
    ],
    cloture: t.cloture,
    pied: [{ texte: t.pied }],
  })
  return { to: content.destinataire, subject, text, html, attachments: [] }
}

/** E1 : constat de fin d'essai, HTML et texte du même document. Message de service : pas de List-Unsubscribe. */
export function buildEssaiConstatEmail(content: EssaiConstatContent): EmailMessage {
  const t = TEXTES_NOTIFICATIONS.essaiConstat
  const lien = lienRenouvellement(content.siteUrl, content.periodeMois)
  const { subject, text, html } = rendreEmail({
    objet: t.objet,
    preheader: t.preheader,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements: [
      { type: 'paragraphe', texte: t.intro(dernierJourInclus(content.expireLe, content.fuseau)) },
      { type: 'paragraphe', texte: t.retourGratuit },
      { type: 'paragraphe', texte: t.masque },
      { type: 'paragraphe', texte: t.sansPrelevement },
      { type: 'paragraphe', texte: t.invitation },
      { type: 'bouton', libelle: t.action, url: lien, lignesTexte: [`${t.action} : ${lien}`] },
    ],
    cloture: t.cloture,
    pied: [{ texte: t.pied }],
  })
  return { to: content.destinataire, subject, text, html, attachments: [] }
}

/** R1 : rappel pendant la grâce, HTML et texte du même document. Message de service : pas de List-Unsubscribe. */
export function buildAbonnementGraceRappelEmail(content: AbonnementGraceRappelContent): EmailMessage {
  const base = TEXTES_NOTIFICATIONS.abonnementGrace
  // Accès offert : les phrases propres à l'origine remplacent celles de l'abonnement payé, les autres sont communes.
  const t = content.offert === true ? { ...base, ...base.offert } : base
  const lien = lienRenouvellement(content.siteUrl, content.periodeMois)
  const intro = content.dernierJour
    ? t.introDernierJour
    : t.intro(dernierJourInclus(content.expireLe, content.fuseau), dernierJourInclus(content.graceJusquau, content.fuseau))
  const { subject, text, html } = rendreEmail({
    objet: content.dernierJour ? t.objetDernierJour : t.objet,
    preheader: t.preheader,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements: [
      { type: 'paragraphe', texte: intro },
      { type: 'paragraphe', texte: t.conserve },
      { type: 'paragraphe', texte: t.sansPrelevement },
      { type: 'paragraphe', texte: t.invitation },
      { type: 'bouton', libelle: t.action, url: lien, lignesTexte: [`${t.action} : ${lien}`] },
    ],
    cloture: t.cloture,
    pied: [{ texte: t.pied }],
  })
  return { to: content.destinataire, subject, text, html, attachments: [] }
}

/** R1 : constat de fin d'abonnement payé, HTML et texte du même document. Message de service : pas de List-Unsubscribe. */
export function buildAbonnementConstatEmail(content: AbonnementConstatContent): EmailMessage {
  const base = TEXTES_NOTIFICATIONS.abonnementConstat
  const t = content.offert === true ? { ...base, ...base.offert } : base
  const lien = lienRenouvellement(content.siteUrl, content.periodeMois)
  const date = dernierJourInclus(content.graceJusquau, content.fuseau)
  const { subject, text, html } = rendreEmail({
    objet: t.objet,
    preheader: t.preheader,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements: [
      { type: 'paragraphe', texte: content.sansGrace === true ? t.introSansGrace(date) : t.intro(date) },
      { type: 'paragraphe', texte: t.retourGratuit },
      { type: 'paragraphe', texte: t.masque },
      { type: 'paragraphe', texte: t.sansPrelevement },
      { type: 'paragraphe', texte: t.invitation },
      { type: 'bouton', libelle: t.action, url: lien, lignesTexte: [`${t.action} : ${lien}`] },
    ],
    cloture: t.cloture,
    pied: [{ texte: t.pied }],
  })
  return { to: content.destinataire, subject, text, html, attachments: [] }
}

export function buildAbonnementEmail(content: AbonnementEmailContent): EmailMessage {
  switch (content.type) {
    case 'abonnement_rappel':
      return buildAbonnementRappelEmail(content)
    case 'abonnement_grace_rappel':
      return buildAbonnementGraceRappelEmail(content)
    case 'abonnement_constat':
      return buildAbonnementConstatEmail(content)
    case 'abonnement_essai_constat':
      return buildEssaiConstatEmail(content)
    case 'paiement_confirme':
      return buildPaiementConfirmeEmail(content)
  }
}

// --- E1 : relances de l'essai gratuit (jour 2 services, jour 7 statistiques) ---

function elementsEssaiRelance(content: EssaiRelanceContent): {
  objet: string
  preheader: string
  elements: DocumentEmail['elements']
} {
  const t = TEXTES_NOTIFICATIONS.essaiRelance
  if (content.type === 'abonnement_essai_services') {
    const url = joinUrl(content.siteUrl, '/studio/services')
    return {
      objet: t.services.objet,
      preheader: t.services.preheader,
      elements: [
        { type: 'paragraphe', texte: t.services.intro },
        { type: 'paragraphe', texte: t.services.detail },
        { type: 'bouton', libelle: t.services.action, url, lignesTexte: [`${t.services.action} : ${url}`] },
      ],
    }
  }
  const s = t.statistiques
  const url = joinUrl(content.siteUrl, '/studio')
  const sansVisite = content.visites + content.clics === 0
  return {
    objet: s.objet,
    preheader: s.preheader,
    elements: [
      ...(sansVisite
        ? [{ type: 'paragraphe', texte: s.partager } as const]
        : [
            { type: 'paragraphe', texte: s.intro } as const,
            {
              type: 'recapitulatif',
              lignes: [
                { libelle: s.visites, valeur: String(content.visites) },
                { libelle: s.clics, valeur: String(content.clics) },
              ],
            } as const,
          ]),
      { type: 'paragraphe', texte: s.fin(dernierJourInclus(content.expireLe, content.fuseau)) },
      { type: 'bouton', libelle: s.action, url, lignesTexte: [`${s.action} : ${url}`] },
    ],
  }
}

/** E1 D8 : HTML et texte issus du même document ; lien de désabonnement dans le pied ET en-têtes List-Unsubscribe. */
export function buildEssaiRelanceEmail(content: EssaiRelanceContent): EmailMessage {
  const jeton = jetonSur(content)
  const t = TEXTES_NOTIFICATIONS.essaiRelance
  const { objet, preheader, elements } = elementsEssaiRelance(content)
  const urlDesabonnement = lienDesabonnement(content, jeton)
  const urlGerer = joinUrl(content.siteUrl, '/studio/compte')
  const { subject, text, html } = rendreEmail({
    objet,
    preheader,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements,
    cloture: t.cloture,
    pied: [
      { texte: t.pied },
      { texte: TEXTES_NOTIFICATIONS.pied.desabonnementEssai(urlDesabonnement), url: urlDesabonnement },
      { texte: TEXTES_NOTIFICATIONS.pied.gerer(urlGerer), url: urlGerer },
    ],
  })
  return { to: content.destinataire, subject, text, html, attachments: [], headers: entetesDesabonnement(content, jeton) }
}

// --- A2 : e-mails d'administration au titulaire (suspension, réactivation, jours offerts, dépublication) ---

function documentAdminCompte(
  content: AdminCompteEmailContent,
  objet: string,
  preheader: string,
  elements: DocumentEmail['elements'],
): DocumentEmail {
  const t = TEXTES_NOTIFICATIONS.adminCompte
  return {
    objet,
    preheader,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: salutation(content.prenom),
    elements,
    cloture: t.cloture,
    pied: [{ texte: t.pied }],
  }
}

function elementsAdminCompte(content: AdminCompteEmailContent): { objet: string, preheader: string, elements: DocumentEmail['elements'] } {
  const t = TEXTES_NOTIFICATIONS.adminCompte
  switch (content.type) {
    case 'utilisateur_suspendu':
      return {
        objet: t.suspendu.objet,
        preheader: t.suspendu.preheader,
        elements: [
          { type: 'paragraphe', texte: t.suspendu.intro },
          { type: 'encadre', texte: t.suspendu.motif(singleLine(content.motif)) },
          { type: 'paragraphe', texte: t.contact },
        ],
      }
    case 'utilisateur_reactive': {
      const url = joinUrl(content.siteUrl, '/connexion')
      return {
        objet: t.reactive.objet,
        preheader: t.reactive.preheader,
        elements: [
          { type: 'paragraphe', texte: t.reactive.intro },
          { type: 'bouton', libelle: t.reactive.action, url, lignesTexte: [`${t.reactive.action} : ${url}`] },
        ],
      }
    }
    case 'utilisateur_jours_offerts':
      return {
        objet: t.joursOfferts.objet(content.jours),
        preheader: t.joursOfferts.preheader,
        elements: [
          { type: 'paragraphe', texte: t.joursOfferts.intro(content.jours) },
          { type: 'paragraphe', texte: t.joursOfferts.echeance(dernierJourInclus(content.expireLe, content.fuseau)) },
        ],
      }
    case 'utilisateur_depubliee':
      return {
        objet: t.depubliee.objet,
        preheader: t.depubliee.preheader,
        elements: [
          { type: 'paragraphe', texte: t.depubliee.intro },
          { type: 'encadre', texte: t.depubliee.motif(singleLine(content.motif)) },
          { type: 'paragraphe', texte: t.contact },
        ],
      }
  }
}

/** Contenu pur d'un e-mail d'administration : HTML et texte issus du même document, aucun accès réseau ni base. */
export function buildAdminCompteEmail(content: AdminCompteEmailContent): EmailMessage {
  const { objet, preheader, elements } = elementsAdminCompte(content)
  const { subject, text, html } = rendreEmail(documentAdminCompte(content, objet, preheader, elements))
  return { to: content.destinataire, subject, text, html, attachments: [] }
}
