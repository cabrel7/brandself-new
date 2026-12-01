import { Temporal } from '@js-temporal/polyfill'
import {
  RAPPEL_JOURNEE_RATTRAPAGE_HEURES,
  RAPPEL_VISITEUR_AVANCE_HEURES,
  RAPPEL_VISITEUR_PREAVIS_MIN_HEURES,
  RAPPEL_VISITEUR_RATTRAPAGE_HEURES,
  RESUME_RATTRAPAGE_HEURES,
} from '../../../shared/notifications'
import { ESSAI_CONSTAT_EMAIL_TYPE, ESSAI_CONSTAT_PEREMPTION_JOURS, ESSAI_EMAIL_TYPES, ESSAI_OCCURRENCE_PREFIXE } from '../../../shared/essai'
import type { EssaiEmailType } from '../../../shared/essai'
import type { CodeAnnulation } from '../../../shared/notifications'
import {
  ABONNEMENT_FUSEAU_REPLI,
  ABONNEMENT_RAPPEL_HEURE_LOCALE,
  ABONNEMENT_RAPPEL_RATTRAPAGE_HEURES,
} from '../../../shared/plans'
import type { AbonnementRappelJours } from '../../../shared/plans'
import {
  CONSTAT_ABONNEMENT_EMAIL_TYPE,
  CONSTAT_ABONNEMENT_PEREMPTION_JOURS,
  OCCURRENCE_CONSTAT_PREFIXE,
  OCCURRENCE_GRACE_PREFIXE,
  RAPPELS_JOURS_MAX,
  RAPPEL_GRACE_EMAIL_TYPE,
} from '../../../shared/rappels-abonnement'
import { HEURE_MS, JOUR_MS } from '../../../shared/temps'
import { ajouterJoursLocaux, normaliserFuseau } from '../plans-regles'

// S9 (docs/specs/S9-notifications.md #83, #102, §4.4) : revalidation PURE d'une ligne d'outbox juste
// avant l'envoi. Les faits (réservation, préférences, vitrine publiée, nombre de rendez-vous du jour,
// destinataire) sont chargés par l'appelant (email-outbox.ts) ; ici on ne fait que décider.
// Renvoie le code d'annulation, ou `null` si l'e-mail peut partir. L'ordre des contrôles est l'ordre
// de priorité des codes de la spec.
// S10 (docs/specs/S10-abonnements.md #122, #123) : deux types s'y ajoutent, `abonnement_rappel` (clé
// d'occurrence `J{7|3|0}:{expire_le ISO}`, helpers purs ci-dessous) et `paiement_confirme` (reçu).

// --- Clé d'occurrence des rappels d'abonnement (S10 #122) ---

/**
 * Caractères : longueur maximale d'une occurrence d'abonnement (`J7:` ou `G30:` + ISO 8601 UTC de 24 caractères,
 * `FIN:` + ISO = 28). Garder synchronisé avec le CHECK de la migration 0037.
 */
export const OCCURRENCE_RAPPEL_ABONNEMENT_LONGUEUR_MAX = 32
const PREFIXE_JOURS = 'J'
const SEPARATEUR_OCCURRENCE = ':'
const OCCURRENCE_RAPPEL_FORMAT = /^J(\d{1,2}):(.+)$/
const OCCURRENCE_GRACE_FORMAT = /^G(\d{1,2}):(.+)$/

/** Date ISO de l'échéance portée par une occurrence ; `null` hors aller-retour exact (« 2026-12-03 », fuseau explicite, espaces…). */
function analyserEcheanceIso(iso: string | undefined): Date | null {
  if (iso === undefined) return null
  const expireLe = new Date(iso)
  return Number.isNaN(expireLe.getTime()) || expireLe.toISOString() !== iso ? null : expireLe
}

/** Entier de `min` à `RAPPELS_JOURS_MAX` écrit sans zéro initial (« 07 » est refusé : une seule clé par valeur) ; `null` sinon. */
function analyserJours(texte: string | undefined, min: number): number | null {
  if (texte === undefined) return null
  const jours = Number(texte)
  return Number.isInteger(jours) && String(jours) === texte && jours >= min && jours <= RAPPELS_JOURS_MAX ? jours : null
}

function verifierLongueur(occurrence: string): string {
  if (occurrence.length > OCCURRENCE_RAPPEL_ABONNEMENT_LONGUEUR_MAX) throw new RangeError('occurrence trop longue')
  return occurrence
}

function verifierJours(jours: number, min: number): void {
  if (!Number.isInteger(jours) || jours < min || jours > RAPPELS_JOURS_MAX) throw new RangeError('jours hors bornes')
}

/**
 * `J7:2026-12-03T23:00:00.000Z` : le rappel est lié à UNE échéance, un renouvellement en change la clé. `jours` : tout
 * entier de 0 à 30 (R1 : le calendrier est configurable).
 */
export function construireOccurrenceRappel(jours: AbonnementRappelJours, expireLe: Date): string {
  verifierJours(jours, 0)
  return verifierLongueur(`${PREFIXE_JOURS}${jours}${SEPARATEUR_OCCURRENCE}${expireLe.toISOString()}`)
}

/** Inverse de `construireOccurrenceRappel` ; `null` si la clé n'a pas exactement cette forme. */
export function analyserOccurrenceRappel(occurrence: string): { jours: AbonnementRappelJours, expireLe: Date } | null {
  const correspondance = OCCURRENCE_RAPPEL_FORMAT.exec(occurrence)
  if (correspondance === null) return null
  const jours = analyserJours(correspondance[1], 0)
  const expireLe = analyserEcheanceIso(correspondance[2])
  return jours === null || expireLe === null ? null : { jours, expireLe }
}

// --- Rappels de grâce et constat de fin d'abonnement payé (R1) ---

/** `G4:2026-12-11T23:00:00.000Z` : rappel de grâce, `n` jours après la fin de la période payée (1 à 30), lié à UNE échéance. */
export function construireOccurrenceGrace(jours: number, expireLe: Date): string {
  verifierJours(jours, 1)
  return verifierLongueur(`${OCCURRENCE_GRACE_PREFIXE}${jours}${SEPARATEUR_OCCURRENCE}${expireLe.toISOString()}`)
}

/** Inverse de `construireOccurrenceGrace` ; `null` si la clé n'a pas exactement cette forme (aller-retour ISO exact). */
export function analyserOccurrenceGrace(occurrence: string): { jours: number, expireLe: Date } | null {
  const correspondance = OCCURRENCE_GRACE_FORMAT.exec(occurrence)
  if (correspondance === null) return null
  const jours = analyserJours(correspondance[1], 1)
  const expireLe = analyserEcheanceIso(correspondance[2])
  return jours === null || expireLe === null ? null : { jours, expireLe }
}

/** `FIN:2026-12-11T23:00:00.000Z` : constat de fin d'abonnement payé, lié à UNE échéance (un renouvellement en change la clé). */
export function construireOccurrenceConstat(expireLe: Date): string {
  return verifierLongueur(`${OCCURRENCE_CONSTAT_PREFIXE}${expireLe.toISOString()}`)
}

/** Échéance portée par l'occurrence du constat ; `null` si la clé n'a pas exactement cette forme (aller-retour ISO exact). */
export function analyserOccurrenceConstat(occurrence: string): Date | null {
  if (!occurrence.startsWith(OCCURRENCE_CONSTAT_PREFIXE)) return null
  return analyserEcheanceIso(occurrence.slice(OCCURRENCE_CONSTAT_PREFIXE.length))
}

/** Fin de la grâce (EXCLUSIVE) : l'échéance + `graceJours` jours civils locaux, comme `resoudrePlanEffectif`. */
export function graceJusquauDe(expireLe: Date, graceJours: number, fuseau: string): Date {
  return ajouterJoursLocaux(expireLe, graceJours, fuseau)
}

/**
 * Dernier jour de grâce EFFECTIF, en décalage de jours depuis le dernier jour payé `D` : `G` si le 9 h local du jour
 * `D + G` tombe avant la fin de la grâce, sinon `G - 1` (échéance entre minuit et 9 h : `graceJusquau` arrive avant 9 h ce
 * jour-là, un rappel à 9 h serait déjà hors grâce). `graceJours >= 1`. PURE.
 */
export function dernierJourGraceEffectif(expireLe: Date, graceJours: number, fuseau: string): number {
  const zone = normaliserFuseau(fuseau)
  const dernierJourPaye = Temporal.Instant.fromEpochMilliseconds(expireLe.getTime() - 1).toZonedDateTimeISO(zone).toPlainDate()
  const neuf = dernierJourPaye
    .add({ days: graceJours })
    .toZonedDateTime({ timeZone: zone, plainTime: Temporal.PlainTime.from({ hour: ABONNEMENT_RAPPEL_HEURE_LOCALE }) })
  return neuf.epochMilliseconds < graceJusquauDe(expireLe, graceJours, zone).getTime() ? graceJours : graceJours - 1
}

/**
 * Fin de grâce EXCLUSIVE telle que l'e-mail l'écrit : minuit local qui suit le dernier jour de grâce effectif (la date
 * « jusqu'au X inclus » est celle de cet instant moins 1 ms). Pour une échéance alignée sur minuit, c'est `graceJusquau`.
 * Sans grâce (`graceJours = 0`) : `graceJusquau`. PURE.
 */
export function finGraceEffective(expireLe: Date, graceJours: number, fuseau: string): Date {
  if (graceJours < 1) return graceJusquauDe(expireLe, graceJours, fuseau)
  const zone = normaliserFuseau(fuseau)
  const dernierJourPaye = Temporal.Instant.fromEpochMilliseconds(expireLe.getTime() - 1).toZonedDateTimeISO(zone).toPlainDate()
  const jours = dernierJourGraceEffectif(expireLe, graceJours, zone) + 1
  return new Date(dernierJourPaye.add({ days: jours }).toZonedDateTime(zone).epochMilliseconds)
}

/**
 * Instant prévu du constat : 9 h locale le jour de la fin de la grâce (jour civil de `graceJusquau`) ; si cet instant est
 * antérieur à la fin de la grâce (échéance non alignée sur minuit, ex. une prolongation), 9 h le lendemain. PURE ; un
 * fuseau invalide se replie sur `ABONNEMENT_FUSEAU_REPLI`. (Définie ici, module pur, pour que la revalidation et le
 * planificateur la partagent sans import circulaire ; `abonnements.ts` la ré-exporte.)
 */
export function instantConstatAbonnement(expireLe: Date, graceJours: number, fuseau: string): Date {
  const zone = normaliserFuseau(fuseau)
  const graceJusquau = graceJusquauDe(expireLe, graceJours, zone)
  const jour = Temporal.Instant.fromEpochMilliseconds(graceJusquau.getTime()).toZonedDateTimeISO(zone).toPlainDate()
  const neuf = (date: Temporal.PlainDate) =>
    date.toZonedDateTime({ timeZone: zone, plainTime: Temporal.PlainTime.from({ hour: ABONNEMENT_RAPPEL_HEURE_LOCALE }) })
  const instant = neuf(jour)
  return new Date((instant.epochMilliseconds < graceJusquau.getTime() ? neuf(jour.add({ days: 1 })) : instant).epochMilliseconds)
}

// --- Rappel d'abonnement MANUEL (A3, D-A3-07) ---

/**
 * Préfixe d'une occurrence de rappel envoyé À LA DEMANDE de l'administrateur : `MANUEL:<ISO de la demande>` (31
 * caractères). EN MAJUSCULES : `emails_transactionnels_occurrence_check` n'accepte que `[0-9A-Z:.-]` (la constante
 * `RAPPEL_MANUEL_OCCURRENCE_PREFIXE = 'manuel:'` de shared/admin-paiements.ts serait refusée par la base).
 */
export const OCCURRENCE_RAPPEL_MANUEL_PREFIXE = 'MANUEL:'

/** `MANUEL:2026-12-03T10:15:00.000Z` : la clé identifie la DEMANDE, pas l'échéance (les jours restants se calculent à l'envoi). */
export function construireOccurrenceRappelManuel(demandeLe: Date): string {
  return `${OCCURRENCE_RAPPEL_MANUEL_PREFIXE}${demandeLe.toISOString()}`
}

/** Instant de la demande d'un rappel manuel ; `null` si la clé n'a pas exactement cette forme (aller-retour ISO exact). */
export function analyserOccurrenceRappelManuel(occurrence: string): Date | null {
  if (!occurrence.startsWith(OCCURRENCE_RAPPEL_MANUEL_PREFIXE)) return null
  const iso = occurrence.slice(OCCURRENCE_RAPPEL_MANUEL_PREFIXE.length)
  const demandeLe = new Date(iso)
  if (Number.isNaN(demandeLe.getTime()) || demandeLe.toISOString() !== iso) return null
  return demandeLe
}

/**
 * Jours restants au moment de l'ENVOI, en jours calendaires du fuseau du destinataire : écart entre aujourd'hui et le
 * dernier jour payé inclus, dans le fuseau du destinataire (repli `Africa/Douala`, comme `users.fuseau` par défaut ; même sens que `J7`, `J3`, `J0`). `0` = dernier jour, `1` = demain. PURE, jamais négatif.
 */
export function joursRappelManuel(expireLe: Date, now: Date, fuseau: string = ABONNEMENT_FUSEAU_REPLI): number {
  const dernierJour = Temporal.Instant.fromEpochMilliseconds(expireLe.getTime() - 1).toZonedDateTimeISO(fuseau).toPlainDate()
  const aujourdhui = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(fuseau).toPlainDate()
  return Math.max(0, aujourdhui.until(dernierJour, { largestUnit: 'days' }).days)
}

// --- Relances de l'essai gratuit (E1 D8) ---

/** Origine d'un abonnement d'essai (`abonnements.origine`). */
const ORIGINE_ESSAI = 'essai'

/** `ESSAI:2026-12-03T23:00:00.000Z` : la relance est liée à UNE fin d'essai ; une prolongation en change la clé. */
export function construireOccurrenceEssai(finLe: Date): string {
  return `${ESSAI_OCCURRENCE_PREFIXE}${finLe.toISOString()}`
}

/** Fin d'essai portée par l'occurrence ; `null` si la clé n'a pas exactement cette forme (aller-retour ISO exact). */
export function analyserOccurrenceEssai(occurrence: string): Date | null {
  if (!occurrence.startsWith(ESSAI_OCCURRENCE_PREFIXE)) return null
  const iso = occurrence.slice(ESSAI_OCCURRENCE_PREFIXE.length)
  const finLe = new Date(iso)
  if (Number.isNaN(finLe.getTime()) || finLe.toISOString() !== iso) return null
  return finLe
}

interface EntreeBase {
  /** Clé d'occurrence de la ligne d'outbox. */
  occurrence: string
  /** Date de création de la ligne : référence du rattrapage des e-mails du professionnel. */
  createdAt: Date
}

export interface EntreeRappelVisiteur extends EntreeBase {
  type: 'reservation_visiteur_rappel'
  /** `null` : réservation introuvable. `statut` est celui de la base (chaîne). */
  reservation: { statut: string, rappelEmail: boolean, debut: Date, vitrinePubliee: boolean } | null
}

export interface EntreeResumeHebdo extends EntreeBase {
  type: 'utilisateur_resume_hebdo'
  /** `null` : compte introuvable. `destinataire` : une adresse d'envoi existe. */
  utilisateur: { emailHebdo: boolean, vitrinePubliee: boolean, destinataire: boolean } | null
}

export interface EntreeRappelJournee extends EntreeBase {
  type: 'utilisateur_rappel_journee'
  utilisateur: { emailRappelJour: boolean, destinataire: boolean, rendezVousDansJournee: number } | null
}

export interface EntreeRappelAbonnement extends EntreeBase {
  type: 'abonnement_rappel'
  /** `null` : abonnement introuvable. `expireLe` est l'échéance COURANTE (exclusive) de l'abonnement. */
  abonnement: { expireLe: Date, destinataire: boolean } | null
}

export interface EntreePaiementConfirme extends EntreeBase {
  type: 'paiement_confirme'
  /**
   * `null` : paiement introuvable. `statut` est celui de la base (chaîne). `utilisateurPresent` : le compte
   * existe encore (`paiements.user_id` passe à NULL à la suppression du compte). `destinataire` : adresse d'envoi.
   */
  paiement: { statut: string, utilisateurPresent: boolean, destinataire: boolean } | null
}

/**
 * E1 : constat de fin d'essai (e-mail de service). `abonnement` `null` : introuvable. `origine` et `expireLe` sont ceux
 * de la base ; `destinataire` : une adresse d'envoi existe.
 */
export interface EntreeEssaiConstat extends EntreeBase {
  type: typeof ESSAI_CONSTAT_EMAIL_TYPE
  abonnement: { origine: string, expireLe: Date, destinataire: boolean } | null
}

/**
 * R1 : rappel de grâce (`G{n}`) et constat de fin d'abonnement payé (`FIN`). `abonnement` `null` : introuvable.
 * `expireLe`, `origine`, `fuseau` sont ceux de la base ; `graceJours` le réglage COURANT (`abonnement.grace_jours`) ;
 * `destinataire` : une adresse d'envoi existe.
 */
export interface FaitsAbonnementGrace {
  origine: string
  expireLe: Date
  graceJours: number
  fuseau: string
  destinataire: boolean
}

export interface EntreeRappelGrace extends EntreeBase {
  type: typeof RAPPEL_GRACE_EMAIL_TYPE
  abonnement: FaitsAbonnementGrace | null
}

export interface EntreeConstatAbonnement extends EntreeBase {
  type: typeof CONSTAT_ABONNEMENT_EMAIL_TYPE
  abonnement: FaitsAbonnementGrace | null
}

export interface EntreeEssaiRelance extends EntreeBase {
  type: EssaiEmailType
  /**
   * `null` : abonnement introuvable. `origine` est celle de la base (chaîne) ; `expireLe` l'échéance COURANTE
   * (exclusive) ; `emailHebdo` la préférence du compte ; `contenuDejaAjoute` n'est renseigné que pour la relance
   * « services » (une réalisation, ou un service créé après la vitrine).
   */
  abonnement: {
    origine: string
    expireLe: Date
    emailHebdo: boolean
    destinataire: boolean
    contenuDejaAjoute: boolean
    /** Un autre e-mail `relationnel` du compte (résumé ou relance d'essai) est DÉJÀ PARTI cette semaine locale (S9 #88). */
    relationnelDejaPartiCetteSemaine: boolean
  } | null
}

/** Types historiques (S7) : jamais annulés par la revalidation (pas de régression, #102). */
export interface EntreeHistorique extends EntreeBase {
  type: string
}

export type EntreePertinence =
  | EntreeRappelVisiteur
  | EntreeResumeHebdo
  | EntreeRappelJournee
  | EntreeRappelAbonnement
  | EntreePaiementConfirme
  | EntreeEssaiRelance
  | EntreeEssaiConstat
  | EntreeRappelGrace
  | EntreeConstatAbonnement
  | EntreeHistorique

/** Paramètres réglables ; les valeurs par défaut viennent de shared/notifications.ts et shared/plans.ts. */
export interface ReglagesPertinence {
  rappelAvanceHeures: number
  rappelRattrapageHeures: number
  /** Garde défensive : inatteignable avec les valeurs par défaut (le rattrapage de 6 h la couvre). */
  rappelPreavisMinHeures: number
  resumeRattrapageHeures: number
  journeeRattrapageHeures: number
  abonnementRattrapageHeures: number
}

export const REGLAGES_PERTINENCE_DEFAUT: ReglagesPertinence = {
  rappelAvanceHeures: RAPPEL_VISITEUR_AVANCE_HEURES,
  rappelRattrapageHeures: RAPPEL_VISITEUR_RATTRAPAGE_HEURES,
  rappelPreavisMinHeures: RAPPEL_VISITEUR_PREAVIS_MIN_HEURES,
  resumeRattrapageHeures: RESUME_RATTRAPAGE_HEURES,
  journeeRattrapageHeures: RAPPEL_JOURNEE_RATTRAPAGE_HEURES,
  abonnementRattrapageHeures: ABONNEMENT_RAPPEL_RATTRAPAGE_HEURES,
}

function estRappelVisiteur(entree: EntreePertinence): entree is EntreeRappelVisiteur {
  return entree.type === 'reservation_visiteur_rappel'
}

function estResumeHebdo(entree: EntreePertinence): entree is EntreeResumeHebdo {
  return entree.type === 'utilisateur_resume_hebdo'
}

function estRappelJournee(entree: EntreePertinence): entree is EntreeRappelJournee {
  return entree.type === 'utilisateur_rappel_journee'
}

function estRappelAbonnement(entree: EntreePertinence): entree is EntreeRappelAbonnement {
  return entree.type === 'abonnement_rappel'
}

function estPaiementConfirme(entree: EntreePertinence): entree is EntreePaiementConfirme {
  return entree.type === 'paiement_confirme'
}

function estEssaiRelance(entree: EntreePertinence): entree is EntreeEssaiRelance {
  return (ESSAI_EMAIL_TYPES as readonly string[]).includes(entree.type)
}

function estEssaiConstat(entree: EntreePertinence): entree is EntreeEssaiConstat {
  return entree.type === ESSAI_CONSTAT_EMAIL_TYPE
}

function estRappelGrace(entree: EntreePertinence): entree is EntreeRappelGrace {
  return entree.type === RAPPEL_GRACE_EMAIL_TYPE
}

function estConstatAbonnement(entree: EntreePertinence): entree is EntreeConstatAbonnement {
  return entree.type === CONSTAT_ABONNEMENT_EMAIL_TYPE
}

function apresRattrapage(creeLe: Date, now: Date, heures: number): boolean {
  return now.getTime() > creeLe.getTime() + heures * HEURE_MS
}

function pertinenceRappelVisiteur(entree: EntreeRappelVisiteur, now: Date, reglages: ReglagesPertinence): CodeAnnulation | null {
  const { reservation } = entree
  if (reservation === null) return 'ENTITE_INTROUVABLE'
  if (reservation.statut !== 'confirmee') return 'RESERVATION_NON_CONFIRMEE'
  if (!reservation.rappelEmail) return 'PREFERENCE_DESACTIVEE'
  // Vitrine dépubliée depuis la planification : plus rien ne doit partir en son nom (comme le résumé).
  if (!reservation.vitrinePubliee) return 'VITRINE_NON_PUBLIEE'
  // Rendez-vous déplacé : la ligne a été planifiée pour un autre début.
  if (reservation.debut.toISOString() !== entree.occurrence) return 'RAPPEL_PERIME'
  const debut = reservation.debut.getTime()
  const prevu = debut - reglages.rappelAvanceHeures * HEURE_MS
  if (now.getTime() > prevu + reglages.rappelRattrapageHeures * HEURE_MS) return 'RAPPEL_PERIME'
  if (now.getTime() > debut - reglages.rappelPreavisMinHeures * HEURE_MS) return 'RAPPEL_PERIME'
  return null
}

function pertinenceResumeHebdo(entree: EntreeResumeHebdo, now: Date, reglages: ReglagesPertinence): CodeAnnulation | null {
  const { utilisateur } = entree
  if (utilisateur === null) return 'ENTITE_INTROUVABLE'
  if (!utilisateur.emailHebdo) return 'PREFERENCE_DESACTIVEE'
  if (!utilisateur.vitrinePubliee) return 'VITRINE_NON_PUBLIEE'
  if (apresRattrapage(entree.createdAt, now, reglages.resumeRattrapageHeures)) return 'RAPPEL_PERIME'
  if (!utilisateur.destinataire) return 'DESTINATAIRE_ABSENT'
  return null
}

function pertinenceRappelJournee(entree: EntreeRappelJournee, now: Date, reglages: ReglagesPertinence): CodeAnnulation | null {
  const { utilisateur } = entree
  if (utilisateur === null) return 'ENTITE_INTROUVABLE'
  if (!utilisateur.emailRappelJour) return 'PREFERENCE_DESACTIVEE'
  if (apresRattrapage(entree.createdAt, now, reglages.journeeRattrapageHeures)) return 'RAPPEL_PERIME'
  if (utilisateur.rendezVousDansJournee <= 0) return 'AUCUN_RENDEZ_VOUS'
  if (!utilisateur.destinataire) return 'DESTINATAIRE_ABSENT'
  return null
}

/**
 * S10 #122 : le rappel est lié à l'échéance qui l'a fait naître (occurrence). Échéance différente de l'échéance
 * courante : renouvelé (`ABONNEMENT_RENOUVELE`). Échéance atteinte ou rattrapage dépassé : `RAPPEL_PERIME`.
 */
function pertinenceRappelAbonnement(entree: EntreeRappelAbonnement, now: Date, reglages: ReglagesPertinence): CodeAnnulation | null {
  const { abonnement } = entree
  if (abonnement === null) return 'ENTITE_INTROUVABLE'
  // A3 : rappel manuel. Pas de lien avec UNE échéance (la demande vaut pour l'échéance courante) : périmé si
  // l'abonnement est échu ou si la demande est trop ancienne (même rattrapage que les rappels planifiés).
  if (analyserOccurrenceRappelManuel(entree.occurrence) !== null) {
    if (now.getTime() >= abonnement.expireLe.getTime()) return 'RAPPEL_PERIME'
    if (apresRattrapage(entree.createdAt, now, reglages.abonnementRattrapageHeures)) return 'RAPPEL_PERIME'
    return abonnement.destinataire ? null : 'DESTINATAIRE_ABSENT'
  }
  const rappel = analyserOccurrenceRappel(entree.occurrence)
  if (rappel === null) return 'RAPPEL_PERIME'
  if (rappel.expireLe.getTime() !== abonnement.expireLe.getTime()) return 'ABONNEMENT_RENOUVELE'
  if (now.getTime() >= abonnement.expireLe.getTime()) return 'RAPPEL_PERIME'
  if (apresRattrapage(entree.createdAt, now, reglages.abonnementRattrapageHeures)) return 'RAPPEL_PERIME'
  if (!abonnement.destinataire) return 'DESTINATAIRE_ABSENT'
  return null
}

/** S10 #123 : le reçu ne part que pour un paiement `reussi`. Aucune péremption : un reçu en retard reste utile. */
function pertinencePaiementConfirme(entree: EntreePaiementConfirme): CodeAnnulation | null {
  const { paiement } = entree
  if (paiement === null) return 'ENTITE_INTROUVABLE'
  if (paiement.statut !== 'reussi') return 'PAIEMENT_NON_REUSSI'
  if (!paiement.utilisateurPresent) return 'ENTITE_INTROUVABLE'
  if (!paiement.destinataire) return 'DESTINATAIRE_ABSENT'
  return null
}

/**
 * E1 D8 : relance de l'essai. Annulée si l'abonnement n'est plus un essai (payé, offert, rendu gratuit : D12), si la
 * fin d'essai a changé ou est atteinte (`RAPPEL_PERIME`), si la préférence `email_hebdo` est coupée, si aucune
 * adresse n'existe, ou (relance « services » seulement) si du contenu a déjà été ajouté. Plafond S9 #88 (un e-mail
 * relationnel par semaine et par compte) : annulée (`PLAFOND_RELATIONNEL`) si un autre est déjà parti cette semaine ;
 * contrôlé en dernier (une relance sans objet garde son code propre).
 */
function pertinenceEssaiRelance(entree: EntreeEssaiRelance, now: Date): CodeAnnulation | null {
  const { abonnement } = entree
  if (abonnement === null) return 'ENTITE_INTROUVABLE'
  if (abonnement.origine !== ORIGINE_ESSAI) return 'ESSAI_TERMINE'
  const finLe = analyserOccurrenceEssai(entree.occurrence)
  if (finLe === null || finLe.getTime() !== abonnement.expireLe.getTime()) return 'RAPPEL_PERIME'
  if (now.getTime() >= abonnement.expireLe.getTime()) return 'RAPPEL_PERIME'
  if (!abonnement.destinataire) return 'DESTINATAIRE_ABSENT'
  if (!abonnement.emailHebdo) return 'PREFERENCE_DESACTIVEE'
  if (entree.type === 'abonnement_essai_services' && abonnement.contenuDejaAjoute) return 'CONTENU_DEJA_AJOUTE'
  if (abonnement.relationnelDejaPartiCetteSemaine) return 'PLAFOND_RELATIONNEL'
  return null
}

/**
 * E1 : constat de fin d'essai. Ne part que si l'essai n'a PAS été converti ni prolongé : une échéance différente de
 * celle de l'occurrence (paiement, jours offerts) donne `ABONNEMENT_RENOUVELE` ; une origine qui n'est plus `essai`
 * (offert, rendu gratuit) `ESSAI_TERMINE`. Avant la fin de l'essai, ou au-delà de `ESSAI_CONSTAT_PEREMPTION_JOURS`
 * jours après, `RAPPEL_PERIME` (jamais d'e-mail de constat en retard de plusieurs jours).
 */
function pertinenceEssaiConstat(entree: EntreeEssaiConstat, now: Date): CodeAnnulation | null {
  const { abonnement } = entree
  if (abonnement === null) return 'ENTITE_INTROUVABLE'
  const finLe = analyserOccurrenceEssai(entree.occurrence)
  if (finLe === null) return 'RAPPEL_PERIME'
  if (finLe.getTime() !== abonnement.expireLe.getTime()) return 'ABONNEMENT_RENOUVELE'
  if (abonnement.origine !== ORIGINE_ESSAI) return 'ESSAI_TERMINE'
  if (now.getTime() < finLe.getTime()) return 'RAPPEL_PERIME'
  if (now.getTime() > finLe.getTime() + ESSAI_CONSTAT_PEREMPTION_JOURS * JOUR_MS) return 'RAPPEL_PERIME'
  if (!abonnement.destinataire) return 'DESTINATAIRE_ABSENT'
  return null
}

/**
 * R1 : rappel de grâce `G{n}`. Revalidé à l'envoi avec les faits COURANTS : renouvelé ou prolongé (échéance différente :
 * `ABONNEMENT_RENOUVELE`), devenu un essai, palier au-delà de la grâce courante (réglage réduit depuis la pose), grâce
 * terminée, ou rattrapage de 6 h dépassé (`RAPPEL_PERIME`). E-mail de service : aucun plafond relationnel.
 * Le rappel manuel de l'administrateur (`MANUEL:…`) suit les mêmes contrôles, sans palier.
 */
function pertinenceRappelGrace(entree: EntreeRappelGrace, now: Date, reglages: ReglagesPertinence): CodeAnnulation | null {
  const { abonnement } = entree
  if (abonnement === null) return 'ENTITE_INTROUVABLE'
  // Rappel MANUEL de l'administrateur (`MANUEL:<ISO de la demande>`, A3) : la clé ne porte pas l'échéance. Il n'est posé que
  // pour un abonnement échu : une échéance désormais dans le futur signifie « renouvelé depuis la demande ».
  const manuel = analyserOccurrenceRappelManuel(entree.occurrence) !== null
  const rappel = manuel ? null : analyserOccurrenceGrace(entree.occurrence)
  if (!manuel && rappel === null) return 'RAPPEL_PERIME'
  if (manuel ? now.getTime() < abonnement.expireLe.getTime() : rappel?.expireLe.getTime() !== abonnement.expireLe.getTime()) {
    return 'ABONNEMENT_RENOUVELE'
  }
  if (abonnement.origine === ORIGINE_ESSAI) return 'RAPPEL_PERIME'
  const graceJusquau = graceJusquauDe(abonnement.expireLe, abonnement.graceJours, abonnement.fuseau)
  if ((rappel !== null && rappel.jours > abonnement.graceJours) || now.getTime() >= graceJusquau.getTime()) return 'RAPPEL_PERIME'
  if (apresRattrapage(entree.createdAt, now, reglages.abonnementRattrapageHeures)) return 'RAPPEL_PERIME'
  if (!abonnement.destinataire) return 'DESTINATAIRE_ABSENT'
  return null
}

/**
 * R1 : constat de fin d'abonnement payé `FIN`. Ne part qu'après la fin de la grâce COURANTE (`now >= graceJusquau`, donc
 * pas si la grâce a été allongée depuis la pose) et au plus `CONSTAT_ABONNEMENT_PEREMPTION_JOURS` jours après l'instant
 * prévu. Phrase générique : aucune condition sur le contenu masqué (R1 D10).
 */
function pertinenceConstatAbonnement(entree: EntreeConstatAbonnement, now: Date): CodeAnnulation | null {
  const { abonnement } = entree
  if (abonnement === null) return 'ENTITE_INTROUVABLE'
  const expireLe = analyserOccurrenceConstat(entree.occurrence)
  if (expireLe === null) return 'RAPPEL_PERIME'
  if (expireLe.getTime() !== abonnement.expireLe.getTime()) return 'ABONNEMENT_RENOUVELE'
  if (abonnement.origine === ORIGINE_ESSAI) return 'RAPPEL_PERIME'
  const graceJusquau = graceJusquauDe(abonnement.expireLe, abonnement.graceJours, abonnement.fuseau)
  if (now.getTime() < graceJusquau.getTime()) return 'RAPPEL_PERIME'
  const prevu = instantConstatAbonnement(abonnement.expireLe, abonnement.graceJours, abonnement.fuseau)
  if (now.getTime() > prevu.getTime() + CONSTAT_ABONNEMENT_PEREMPTION_JOURS * JOUR_MS) return 'RAPPEL_PERIME'
  if (!abonnement.destinataire) return 'DESTINATAIRE_ABSENT'
  return null
}

/**
 * Rappel de grâce MANUEL (A3 pendant la grâce) : jours calendaires locaux depuis le dernier jour payé `D` (1 = le lendemain
 * de la fin de la période payée ; 0 possible si l'échéance tombe avant 9 h), et vrai si c'est le dernier jour de grâce
 * effectif ou après. Calculé à l'ENVOI. `graceJours >= 1`. PURE.
 */
export function situationGraceManuelle(expireLe: Date, now: Date, graceJours: number, fuseau: string): { jours: number, dernierJour: boolean } {
  const zone = normaliserFuseau(fuseau)
  const dernierJourPaye = Temporal.Instant.fromEpochMilliseconds(expireLe.getTime() - 1).toZonedDateTimeISO(zone).toPlainDate()
  const aujourdhui = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(zone).toPlainDate()
  const jours = Math.max(0, dernierJourPaye.until(aujourdhui, { largestUnit: 'days' }).days)
  return { jours, dernierJour: graceJours >= 1 && jours >= dernierJourGraceEffectif(expireLe, graceJours, zone) }
}

export function evaluerPertinence(
  entree: EntreePertinence,
  now: Date,
  reglages: ReglagesPertinence = REGLAGES_PERTINENCE_DEFAUT,
): CodeAnnulation | null {
  if (estRappelVisiteur(entree)) return pertinenceRappelVisiteur(entree, now, reglages)
  if (estResumeHebdo(entree)) return pertinenceResumeHebdo(entree, now, reglages)
  if (estRappelJournee(entree)) return pertinenceRappelJournee(entree, now, reglages)
  if (estRappelAbonnement(entree)) return pertinenceRappelAbonnement(entree, now, reglages)
  if (estPaiementConfirme(entree)) return pertinencePaiementConfirme(entree)
  if (estEssaiRelance(entree)) return pertinenceEssaiRelance(entree, now)
  if (estEssaiConstat(entree)) return pertinenceEssaiConstat(entree, now)
  if (estRappelGrace(entree)) return pertinenceRappelGrace(entree, now, reglages)
  if (estConstatAbonnement(entree)) return pertinenceConstatAbonnement(entree, now)
  return null
}
