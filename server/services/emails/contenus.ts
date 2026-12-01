import { z } from 'zod'
import type { TransactionalEmailType } from '../../../shared/jobs'
import { SUJET_LIBELLES } from '../../../shared/message'
import type { SujetMessage } from '../../../shared/message'
import type { Palette } from '../../../shared/palettes'
import { TITRES, displayName } from '../../../shared/vitrine'
import type { Titre } from '../../../shared/vitrine'
import { formatDureeLongue } from '../../../shared/services'
import { buildReservationIcs } from '../agenda-ics'
import {
  TEXTES_NOTIFICATIONS,
  buildAbonnementEmail,
  buildAdminCompteEmail,
  buildEssaiRelanceEmail,
  buildUtilisateurEmail,
  formatJour,
  formatJourComplet,
  formatHeure,
  singleLine,
} from './notifications-contenus'
import type {
  AbonnementEmailContent,
  AdminCompteEmailContent,
  EssaiRelanceContent,
  UtilisateurEmailContent,
} from './notifications-contenus'
import { rendreEmail, urlEmail } from './gabarit'
import type { DocumentEmail, ElementEmail, IdentiteEmail, LigneRecapitulatif } from './gabarit'
import type { EmailAttachment, EmailMessage } from './transport'

export type {
  AbonnementEmailContent,
  AdminCompteEmailContent,
  EssaiRelanceContent,
  UtilisateurEmailContent,
} from './notifications-contenus'

// Le rappel visiteur (S9) n'a ni pièce jointe ni statut ICS : il a son propre type de contenu.
type ReservationEmailType = Exclude<Extract<TransactionalEmailType, `reservation_${string}`>, 'reservation_visiteur_rappel'>
type DemandeEmailType = Extract<TransactionalEmailType, `demande_${string}`>
type MessageEmailType = Extract<TransactionalEmailType, `message_${string}`>

interface EmailVitrine {
  /** Identifiant public : sert aux liens de la vitrine dans les e-mails au visiteur. */
  username: string
  /** Palette normalisée (repli terracotta) : colore les e-mails écrits au nom du professionnel. */
  palette: Palette
  /** E-mail de contact PUBLIC de la vitrine (jamais celui du compte) : adresse de réponse du visiteur. */
  emailContact?: string | null
  titre: string | null
  prenom: string
  nom: string
  metier: string
  ville: string | null
  fuseau: string
}

interface EmailVisiteur {
  nom: string
  email: string
  telephone: string | null
  motif: string | null
}

interface ServiceEmailInfo {
  titre: string
  dureeMin: number | null
  tarif: string
  prixMontant: number | null
  prixDevise: string | null
  paiementInstructions: string | null
}

interface BaseEmailContent {
  outboxId: string
  generatedAt: Date
  professionnelEmail: string
  vitrine: EmailVitrine
  visiteur: EmailVisiteur
  /** URL publique du site (`NUXT_PUBLIC_SITE_URL`), lue par l'appelant : le contenu est pur. */
  siteUrl: string
}

/** S9 : rappel envoyé au visiteur avant son rendez-vous (HTML + texte, sans ICS, sans désabonnement). */
export interface RappelVisiteurContent extends BaseEmailContent {
  type: 'reservation_visiteur_rappel'
  service: ServiceEmailInfo
  reservation: {
    id: string
    debut: Date
    fin: Date
    paiementChoisi: string
  }
}

// S7-bis : le contenu d'un email de message n'a pas de service (la page Contact n'en
// mentionne pas) ; les réservations et demandes portent le leur. Le visiteur d'un
// message peut être sans téléphone (facultatif).
export type TransactionalEmailContent =
  | RappelVisiteurContent
  | UtilisateurEmailContent
  | AbonnementEmailContent
  | AdminCompteEmailContent
  | EssaiRelanceContent
  | BaseTransactionalEmailContent

type BaseTransactionalEmailContent = BaseEmailContent & (
  | {
      type: ReservationEmailType
      service: ServiceEmailInfo
      reservation: {
        id: string
        debut: Date
        fin: Date
        paiementChoisi: string
      }
      demande?: never
      message?: never
    }
  | {
      type: DemandeEmailType
      service: ServiceEmailInfo
      demande: { id: string }
      reservation?: never
      message?: never
    }
  | {
      type: MessageEmailType
      service?: never
      demande?: never
      reservation?: never
      message: {
        id: string
        nom: string
        email: string
        telephone: string | null
        sujet: SujetMessage
        texte: string
      }
    }
)

function asTitre(value: string | null): Titre | null {
  return TITRES.find((titre) => titre === value) ?? null
}

function professionalName(content: BaseEmailContent): string {
  return singleLine(displayName(asTitre(content.vitrine.titre), content.vitrine.prenom, content.vitrine.nom))
}

function formatDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone,
  }).format(date)
}

function formatPrice(service: ServiceEmailInfo): string {
  const { prixDevise, prixMontant, tarif } = service
  if (tarif === 'gratuit') return 'Gratuit'
  if (tarif === 'devis') return 'Sur devis'
  if (prixMontant === null || prixDevise === null) return 'Payant'
  const amount = prixDevise === 'XAF' ? prixMontant : prixMontant / 100
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(amount)} ${prixDevise}`
}

function paymentRows(service: ServiceEmailInfo, paiementChoisi?: string): LigneRecapitulatif[] {
  const rows: LigneRecapitulatif[] = [{ libelle: 'Tarif', valeur: formatPrice(service) }]
  if (paiementChoisi === 'sur_place') rows.push({ libelle: 'Règlement', valeur: 'sur place' })
  if (service.paiementInstructions) rows.push({ libelle: 'Instructions', valeur: service.paiementInstructions })
  return rows
}

function reservationRows(content: Extract<TransactionalEmailContent, { type: ReservationEmailType }>): LigneRecapitulatif[] {
  return [
    { libelle: 'Service', valeur: content.service.titre },
    { libelle: 'Professionnel', valeur: professionalName(content) },
    { libelle: 'Date', valeur: formatDate(content.reservation.debut, content.vitrine.fuseau) },
    ...(content.service.dureeMin === null ? [] : [{ libelle: 'Durée', valeur: formatDureeLongue(content.service.dureeMin) }]),
    ...(content.vitrine.ville ? [{ libelle: 'Lieu', valeur: content.vitrine.ville }] : []),
    ...paymentRows(content.service, content.reservation.paiementChoisi),
  ]
}

function demandeRows(content: Extract<TransactionalEmailContent, { type: DemandeEmailType }>): LigneRecapitulatif[] {
  return [
    { libelle: 'Service', valeur: content.service.titre },
    { libelle: 'Professionnel', valeur: professionalName(content) },
    ...(content.vitrine.ville ? [{ libelle: 'Ville', valeur: content.vitrine.ville }] : []),
    ...paymentRows(content.service),
  ]
}

function addIcsStatus(ics: string, status: 'TENTATIVE' | 'CONFIRMED'): string {
  const marker = 'END:VEVENT\r\n'
  if (!ics.includes(marker)) throw new Error('ICS_INVALIDE')
  return ics.replace(marker, `STATUS:${status}\r\n${marker}`)
}

function reservationAttachment(
  content: Extract<TransactionalEmailContent, { type: ReservationEmailType }>,
): EmailAttachment {
  // Annulation ET refus (S7-bis) : le visiteur tient un événement TENTATIVE depuis
  // l'email de réception — le retrait du créneau retire l'événement de son agenda.
  const cancelled = content.type === 'reservation_visiteur_annulee' || content.type === 'reservation_visiteur_refusee'
  const confirmed = content.type === 'reservation_visiteur_confirmee'
  const method = cancelled ? 'CANCEL' : 'REQUEST'
  let ics = buildReservationIcs({
    reservationId: content.reservation.id,
    sequence: cancelled ? 2 : confirmed ? 1 : 0,
    method,
    generatedAt: content.generatedAt,
    debut: content.reservation.debut,
    fin: content.reservation.fin,
    serviceTitle: content.service.titre,
    location: content.vitrine.ville ?? '',
  })
  if (!cancelled) ics = addIcsStatus(ics, confirmed ? 'CONFIRMED' : 'TENTATIVE')
  return {
    filename: 'reservation.ics',
    content: Buffer.from(ics, 'utf8'),
    contentType: `text/calendar; charset=utf-8; method=${method}`,
  }
}

/** Textes des e-mails de réservation au visiteur (signature du professionnel validée, décision #26). */
const TEXTES_RESERVATION_VISITEUR = {
  cloture: 'À bientôt,',
  pied: (professionnel: string) => `Vous recevez cet e-mail à la suite de votre réservation sur la vitrine de ${professionnel}.`,
  boutonAnnulee: 'Reprendre rendez-vous',
  boutonRefusee: 'Choisir un autre créneau',
} as const

/** Pages du studio ouvertes par les boutons des e-mails destinés au professionnel (routes de `app/pages/studio/`). */
const CHEMIN_STUDIO_AGENDA = '/studio/agenda'
const CHEMIN_STUDIO_MESSAGES = '/studio/messages'

/** Textes des e-mails destinés au professionnel et des e-mails de demande / rappel au visiteur (vouvoiement chaleureux). */
const TEXTES_RECEPTION = {
  bonjour: 'Bonjour,',
  cloture: 'À bientôt,',
  motif: 'Motif :',
  reservationPro: {
    objet: 'Nouvelle réservation reçue',
    intro: 'Vous avez reçu une nouvelle demande de réservation.',
    suite: 'Connectez-vous à votre studio pour la confirmer.',
    bouton: 'Ouvrir mon agenda',
    pied: 'Vous recevez cet e-mail parce qu’un visiteur a réservé sur votre vitrine. C’est un message de service : il ne peut pas être désactivé.',
  },
  demandePro: {
    objet: 'Nouvelle demande reçue',
    intro: 'Vous avez reçu une nouvelle demande.',
    suite: 'Répondez directement au visiteur lorsque vous êtes disponible.',
    bouton: 'Ouvrir mes messages',
    pied: 'Vous recevez cet e-mail parce qu’un visiteur a fait une demande depuis votre vitrine. C’est un message de service : il ne peut pas être désactivé.',
  },
  messagePro: {
    intro: 'Vous avez reçu un nouveau message depuis votre vitrine.',
    suite: 'Vous pouvez répondre directement à votre visiteur depuis votre messagerie.',
    bouton: 'Ouvrir mes messages',
    pied: 'Vous recevez cet e-mail parce qu’un visiteur vous a écrit depuis votre vitrine. C’est un message de service : il ne peut pas être désactivé.',
  },
  demandeVisiteur: {
    objet: 'Votre demande a bien été reçue',
    intro: 'Votre demande a bien été transmise au professionnel.',
    suite: 'Vous recevrez sa réponse directement.',
    pied: (professionnel: string) => `Vous recevez cet e-mail à la suite de votre demande sur la vitrine de ${professionnel}.`,
  },
  rappelVisiteur: {
    intro: (professionnel: string) => `Petit rappel : votre rendez-vous avec ${professionnel} approche.`,
    empechement: (professionnel: string) => `Un empêchement ? Prévenez ${professionnel} dès que possible depuis sa vitrine :`,
    bouton: 'Voir la vitrine',
  },
} as const

const replyToSchema = z.email()

/**
 * Adresse de réponse = e-mail de contact PUBLIC de la vitrine, jamais celui du compte. Une valeur absente ou
 * invalide est ignorée (le visiteur peut quand même recevoir son e-mail).
 */
export function publicReplyTo(emailContact: string | null | undefined): string | undefined {
  const value = emailContact?.trim()
  if (!value) return undefined
  const verdict = replyToSchema.safeParse(value)
  return verdict.success ? verdict.data : undefined
}

function visitorButton(
  content: Extract<TransactionalEmailContent, { type: ReservationEmailType }>,
): ElementEmail[] {
  if (content.type !== 'reservation_visiteur_annulee' && content.type !== 'reservation_visiteur_refusee') return []
  const libelle = content.type === 'reservation_visiteur_annulee'
    ? TEXTES_RESERVATION_VISITEUR.boutonAnnulee
    : TEXTES_RESERVATION_VISITEUR.boutonRefusee
  const url = urlEmail(content.siteUrl, `/${content.vitrine.username}/agenda`)
  return [{ type: 'bouton', libelle, url, lignesTexte: [`${libelle} : ${url}`] }]
}

function visitorReservationDocument(
  content: Extract<TransactionalEmailContent, { type: ReservationEmailType }>,
  subject: string,
  introduction: string,
): DocumentEmail {
  const professionnel = professionalName(content)
  return {
    objet: subject,
    preheader: introduction,
    siteUrl: content.siteUrl,
    identite: {
      type: 'professionnel',
      nom: professionnel,
      metier: singleLine(content.vitrine.metier),
      palette: content.vitrine.palette,
      vitrineUrl: urlEmail(content.siteUrl, `/${content.vitrine.username}`),
    },
    salutation: 'Bonjour,',
    elements: [
      { type: 'paragraphe', texte: introduction },
      { type: 'recapitulatif', lignes: reservationRows(content) },
      ...visitorButton(content),
    ],
    cloture: TEXTES_RESERVATION_VISITEUR.cloture,
    pied: [{ texte: TEXTES_RESERVATION_VISITEUR.pied(professionnel) }],
  }
}

function visitorReservationEmail(
  content: Extract<TransactionalEmailContent, { type: ReservationEmailType }>,
  subject: string,
  introduction: string,
): EmailMessage {
  const { subject: objet, text, html } = rendreEmail(visitorReservationDocument(content, subject, introduction))
  const replyTo = publicReplyTo(content.vitrine.emailContact)
  return {
    to: content.visiteur.email,
    subject: objet,
    text,
    html,
    ...(replyTo ? { replyTo } : {}),
    attachments: [reservationAttachment(content)],
  }
}

function rappelVisiteurRows(content: RappelVisiteurContent): LigneRecapitulatif[] {
  const { service, vitrine, reservation } = content
  return [
    { libelle: 'Service', valeur: singleLine(service.titre) },
    { libelle: 'Professionnel', valeur: professionalName(content) },
    { libelle: 'Date', valeur: formatJourComplet(reservation.debut, vitrine.fuseau) },
    ...(service.dureeMin === null ? [] : [{ libelle: 'Durée', valeur: formatDureeLongue(service.dureeMin) }]),
    ...(vitrine.ville ? [{ libelle: 'Lieu', valeur: singleLine(vitrine.ville) }] : []),
    { libelle: 'Tarif', valeur: formatPrice(service) },
    ...(reservation.paiementChoisi === 'sur_place' ? [{ libelle: 'Règlement', valeur: 'sur place' }] : []),
  ]
}

/** Identité « professionnel » : e-mails écrits au nom du professionnel, à son visiteur (décision #26). */
function professionalIdentity(content: BaseEmailContent): IdentiteEmail {
  return {
    type: 'professionnel',
    nom: professionalName(content),
    metier: singleLine(content.vitrine.metier),
    palette: content.vitrine.palette,
    vitrineUrl: urlEmail(content.siteUrl, `/${content.vitrine.username}`),
  }
}

/**
 * S9 §5.1 : rappel au visiteur, HTML + texte du même document. Minimisation (#100) : ni motif ni téléphone ; pas
 * de « demain » (le rattrapage peut le rendre faux) ; pas d'ICS (l'événement existe déjà dans son agenda) ; pas
 * de List-Unsubscribe (le visiteur l'a demandé pour CE rendez-vous).
 */
function rappelVisiteurEmail(content: RappelVisiteurContent): EmailMessage {
  const { debut } = content.reservation
  const { fuseau, username } = content.vitrine
  const professionnel = professionalName(content)
  const t = TEXTES_RECEPTION.rappelVisiteur
  const vitrineUrl = urlEmail(content.siteUrl, `/${username}`)
  const { subject, text, html } = rendreEmail({
    objet: `Rappel : votre rendez-vous du ${formatJour(debut, fuseau)} à ${formatHeure(debut, fuseau)}`,
    preheader: t.intro(professionnel),
    siteUrl: content.siteUrl,
    identite: professionalIdentity(content),
    salutation: TEXTES_RECEPTION.bonjour,
    elements: [
      { type: 'paragraphe', texte: t.intro(professionnel) },
      { type: 'recapitulatif', lignes: rappelVisiteurRows(content) },
      { type: 'paragraphe', texte: t.empechement(professionnel) },
      { type: 'bouton', libelle: t.bouton, url: vitrineUrl, lignesTexte: [vitrineUrl] },
    ],
    cloture: TEXTES_RECEPTION.cloture,
    pied: [{ texte: TEXTES_NOTIFICATIONS.pied.rappelVisiteur(professionnel) }],
  })
  return { to: content.visiteur.email, subject, text, html, attachments: [] }
}

interface ProfessionalNoticeOptions {
  objet: string
  intro: string
  rows: readonly LigneRecapitulatif[]
  /** Texte saisi par le visiteur (motif ou message), échappé par le gabarit ; jamais de HTML brut. */
  saisi: { libelle: string | null, texte: string | null }
  suite: string
  bouton: string
  chemin: string
  pied: string
}

/** Visiteur d'une réservation ou d'une demande, vu par le professionnel : nom, e-mail, téléphone (s'il existe). */
function visitorRows(visiteur: EmailVisiteur): LigneRecapitulatif[] {
  return [
    { libelle: 'Visiteur', valeur: singleLine(visiteur.nom) },
    { libelle: 'Email', valeur: singleLine(visiteur.email) },
    ...(visiteur.telephone ? [{ libelle: 'Téléphone', valeur: singleLine(visiteur.telephone) }] : []),
  ]
}

/** E-mail de service au professionnel : identité plateforme, récapitulatif, bouton vers la bonne page du studio. */
function professionalNotice(content: BaseEmailContent, options: ProfessionalNoticeOptions): EmailMessage {
  const { saisi } = options
  const url = urlEmail(content.siteUrl, options.chemin)
  const { subject, text, html } = rendreEmail({
    objet: options.objet,
    preheader: options.intro,
    siteUrl: content.siteUrl,
    identite: { type: 'plateforme' },
    salutation: TEXTES_RECEPTION.bonjour,
    elements: [
      { type: 'paragraphe', texte: options.intro },
      { type: 'recapitulatif', lignes: options.rows },
      ...(saisi.libelle === null ? [] : [{ type: 'paragraphe', texte: saisi.libelle } as const]),
      ...(saisi.texte ? [{ type: 'texteSaisi', texte: saisi.texte } as const] : []),
      { type: 'paragraphe', texte: options.suite },
      { type: 'bouton', libelle: options.bouton, url, lignesTexte: [`${options.bouton} : ${url}`] },
    ],
    cloture: null,
    pied: [{ texte: options.pied }],
  })
  return { to: content.professionnelEmail, subject, text, html, attachments: [] }
}

function reservationProfessionnelEmail(content: Extract<TransactionalEmailContent, { type: ReservationEmailType }>): EmailMessage {
  const t = TEXTES_RECEPTION.reservationPro
  return professionalNotice(content, {
    objet: t.objet,
    intro: t.intro,
    rows: [...reservationRows(content), ...visitorRows(content.visiteur)],
    saisi: { libelle: content.visiteur.motif ? TEXTES_RECEPTION.motif : null, texte: content.visiteur.motif },
    suite: t.suite,
    bouton: t.bouton,
    chemin: CHEMIN_STUDIO_AGENDA,
    pied: t.pied,
  })
}

function demandeProfessionnelEmail(content: Extract<TransactionalEmailContent, { type: DemandeEmailType }>): EmailMessage {
  const t = TEXTES_RECEPTION.demandePro
  return professionalNotice(content, {
    objet: t.objet,
    intro: t.intro,
    rows: [...demandeRows(content), ...visitorRows(content.visiteur)],
    saisi: { libelle: content.visiteur.motif ? TEXTES_RECEPTION.motif : null, texte: content.visiteur.motif },
    suite: t.suite,
    bouton: t.bouton,
    chemin: CHEMIN_STUDIO_MESSAGES,
    pied: t.pied,
  })
}

function demandeVisiteurEmail(content: Extract<TransactionalEmailContent, { type: DemandeEmailType }>): EmailMessage {
  const t = TEXTES_RECEPTION.demandeVisiteur
  const { subject, text, html } = rendreEmail({
    objet: t.objet,
    preheader: t.intro,
    siteUrl: content.siteUrl,
    identite: professionalIdentity(content),
    salutation: TEXTES_RECEPTION.bonjour,
    elements: [
      { type: 'paragraphe', texte: t.intro },
      { type: 'recapitulatif', lignes: demandeRows(content) },
      { type: 'paragraphe', texte: t.suite },
    ],
    cloture: TEXTES_RECEPTION.cloture,
    pied: [{ texte: t.pied(professionalName(content)) }],
  })
  return { to: content.visiteur.email, subject, text, html, attachments: [] }
}

export function buildTransactionalEmail(content: TransactionalEmailContent): EmailMessage {
  switch (content.type) {
    case 'reservation_visiteur_rappel':
      return rappelVisiteurEmail(content)
    case 'utilisateur_rappel_journee':
    case 'utilisateur_resume_hebdo':
      return buildUtilisateurEmail(content)
    case 'abonnement_rappel':
    case 'abonnement_grace_rappel':
    case 'abonnement_constat':
    case 'abonnement_essai_constat':
    case 'paiement_confirme':
      return buildAbonnementEmail(content)
    case 'abonnement_essai_services':
    case 'abonnement_essai_statistiques':
      return buildEssaiRelanceEmail(content)
    case 'utilisateur_suspendu':
    case 'utilisateur_reactive':
    case 'utilisateur_jours_offerts':
    case 'utilisateur_depubliee':
      return buildAdminCompteEmail(content)
    case 'reservation_professionnel_nouvelle':
      return reservationProfessionnelEmail(content)
    case 'reservation_visiteur_recue':
      return visitorReservationEmail(
        content,
        'Votre demande de réservation a bien été reçue',
        'Votre demande a bien été transmise. Elle est en attente de confirmation.',
      )
    case 'reservation_visiteur_confirmee':
      return visitorReservationEmail(
        content,
        'Votre réservation est confirmée',
        'Votre réservation est confirmée. Nous vous attendons avec plaisir.',
      )
    case 'reservation_visiteur_annulee':
      return visitorReservationEmail(
        content,
        'Votre réservation a été annulée',
        'Votre réservation a été annulée. Vous pouvez reprendre rendez-vous depuis la vitrine.',
      )
    case 'reservation_visiteur_refusee':
      // Refus sans blâme : le créneau demandé n'a pas pu être confirmé, un autre est possible.
      return visitorReservationEmail(
        content,
        'Votre demande n’a pas pu être confirmée',
        'Votre demande n’a pas pu être confirmée. Vous pouvez choisir un autre créneau sur la vitrine.',
      )
    case 'demande_professionnel_nouvelle':
      return demandeProfessionnelEmail(content)
    case 'demande_visiteur_recue':
      return demandeVisiteurEmail(content)
    case 'message_professionnel_nouvelle':
      return messageProfessionnelEmail(content)
  }
}

/** S7-bis : le texte du visiteur est transmis tel quel dans le texte, échappé dans le HTML (jamais de HTML brut). */
function messageProfessionnelEmail(
  content: Extract<TransactionalEmailContent, { type: MessageEmailType }>,
): EmailMessage {
  const { message } = content
  const t = TEXTES_RECEPTION.messagePro
  const sujetLibelle = SUJET_LIBELLES[message.sujet]
  return professionalNotice(content, {
    objet: `Nouveau message de ${singleLine(message.nom)} — ${sujetLibelle}`,
    intro: t.intro,
    rows: [
      { libelle: 'De', valeur: singleLine(message.nom) },
      { libelle: 'Email', valeur: message.email },
      ...(message.telephone ? [{ libelle: 'Téléphone', valeur: message.telephone }] : []),
      { libelle: 'Sujet', valeur: sujetLibelle },
    ],
    saisi: { libelle: null, texte: message.texte },
    suite: t.suite,
    bouton: t.bouton,
    chemin: CHEMIN_STUDIO_MESSAGES,
    pied: t.pied,
  })
}
