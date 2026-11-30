import { Temporal } from '@js-temporal/polyfill'
import { and, asc, eq, gt, lte, ne } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { abonnements, users, vitrines } from '../../../shared/db/schema'
import { ESSAI_RAPPELS_JOURS } from '../../../shared/essai'
import { isValidTimeZone } from '../../../shared/fuseau'
import { PLANIFICATION_LOT_UTILISATEURS } from '../../../shared/notifications'
import {
  ABONNEMENT_RAPPEL_HEURE_LOCALE,
  ABONNEMENT_RAPPEL_RATTRAPAGE_HEURES,
  ABONNEMENT_RAPPELS_JOURS,
} from '../../../shared/plans'
import type { AbonnementRappelJours } from '../../../shared/plans'
import {
  CONSTAT_ABONNEMENT_EMAIL_TYPE,
  CONSTAT_ABONNEMENT_PEREMPTION_JOURS,
  RAPPEL_GRACE_EMAIL_TYPE,
  RAPPELS_ECART_MIN_JOURS,
  paliersGraceEffectifs,
} from '../../../shared/rappels-abonnement'
import { JOUR_MS } from '../../../shared/temps'
import { db } from '../../utils/db'
import { lireCalendrierRappels } from '../configuration/lecture'
import { insertScheduledEmailEvents, resolveRecipient } from '../email-outbox'
import { evenementConstat } from '../essai'
import type { ScheduledEmailEvent } from '../email-outbox'
import { lireGraceJours } from '../plans'
import { normaliserFuseau } from '../plans-regles'
import { dansFenetre } from './fenetres'
import {
  construireOccurrenceConstat,
  construireOccurrenceGrace,
  construireOccurrenceRappel,
  dernierJourGraceEffectif,
  graceJusquauDe,
  instantConstatAbonnement,
} from './pertinence'

// S10 (docs/specs/S10-abonnements.md #122, §5.3) : rappels d'échéance dans l'outbox S9.
// R1 (docs/specs/R1-rappels-grace.md §3) : calendrier configurable (version A5 `rappels`), rappels PENDANT la grâce
// (`G{n}`) et constat de fin d'abonnement payé (`FIN`).
// Appelée par `planifierNotifications` (tick de 5 minutes), jamais par un ordonnanceur propre. Une ligne =
// un rappel pour UNE échéance (`occurrence` = `J{n}:{expire_le ISO}`, `G{n}:…`, `FIN:…`), idempotent par l'unicité à 4
// colonnes de l'outbox : un tick rejoué, deux ticks concurrents ou un redémarrage ne doublent rien. Catégorie
// `transactionnel` : aucun plafond hebdomadaire, aucune préférence de désabonnement. E1 (D9) : un abonnement
// d'origine `essai` n'a que les paliers `ESSAI_RAPPELS_JOURS` (J-3, J0) et reste exclu de la grâce (Balayage 2) : son
// constat est celui de E1. Les autres origines (paiement, offert, admin : R1 D3) suivent le calendrier configuré.
// Les paliers de grâce sont CALCULÉS à chaque passage depuis deux sources (calendrier A5 et réglage A4
// `abonnement.grace_jours`), jamais posés d'avance. Aucun journal ne contient d'adresse, de nom ni de fuseau : des
// NOMBRES seulement.

type Database = typeof db

/** Jours ajoutés aux bornes des balayages (décalages horaires, heure d'été, fenêtre de 9 h à 15 h). */
const MARGE_BALAYAGE_JOURS = 2
/** Jours entre la fin de la période payée et le plus tardif des constats : le dernier jour de grâce, puis le jour du constat. */
const JOURS_JUSQU_AU_CONSTAT = 2
const DERNIER_INSTANT_PAYE_MS = 1
const TYPE_RAPPEL_ABONNEMENT = 'abonnement_rappel'
const ORIGINE_ESSAI = 'essai'

export { instantConstatAbonnement }

export interface RappelsAbonnementResultat {
  /** Lignes d'outbox `J{n}` créées par ce passage (avant l'échéance). */
  rappels: number
  /** Lignes d'outbox `G{n}` créées par ce passage (pendant la grâce). */
  rappelsGrace: number
  /** Lignes d'outbox `FIN` créées par ce passage (constat de fin d'abonnement payé). */
  constats: number
  /** Fuseaux distincts invalides rencontrés (leurs abonnements sont ignorés, jamais en erreur). */
  fuseauxInvalides: ReadonlySet<string>
}

/**
 * Rappel dû à cet instant pour cette échéance, ou `null`. PURE (l'horloge est un argument).
 * Dernier jour inclus = date locale du dernier instant payé (`expire_le` est exclusif et vaut le minuit local
 * suivant : pour une échéance alignée, c'est la date locale de `expire_le − 1 jour`). J{n} tombe `n` jours
 * calendaires avant ; l'envoi se fait dans la fenêtre locale `[9 h, 9 h + rattrapage)`.
 * `fuseau` doit être valide (l'appelant le vérifie). `paliers` : jours de rappel de l'origine de l'abonnement.
 */
export function rappelDu(
  expireLe: Date,
  fuseau: string,
  now: Date,
  paliers: readonly AbonnementRappelJours[] = ABONNEMENT_RAPPELS_JOURS,
): AbonnementRappelJours | null {
  if (expireLe.getTime() <= now.getTime()) return null
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(fuseau)
  if (!dansFenetre(local, ABONNEMENT_RAPPEL_HEURE_LOCALE, ABONNEMENT_RAPPEL_RATTRAPAGE_HEURES)) return null
  const dernierJour = Temporal.Instant
    .fromEpochMilliseconds(expireLe.getTime() - DERNIER_INSTANT_PAYE_MS)
    .toZonedDateTimeISO(fuseau)
    .toPlainDate()
  const aujourdhui = local.toPlainDate()
  return paliers.find((jours) => dernierJour.subtract({ days: jours }).equals(aujourdhui)) ?? null
}

/**
 * Rappel de grâce dû à cet instant (`G{n}`), ou `null`. PURE. `paliersGrace` : paliers EFFECTIFS
 * (`paliersGraceEffectifs(config.graceApresJours, graceJours)`), dont le dernier est le dernier jour de grâce. Le jour
 * de grâce `n` est le jour local `D + n`, où `D` est la date locale de `expire_le − 1 ms` (dernier jour payé). Dû
 * seulement après l'échéance, avant la fin de la grâce (le dernier palier vaut la durée de la grâce : il en fixe la
 * borne) et dans la fenêtre locale `[9 h, 9 h + rattrapage)`.
 */
export function rappelGraceDu(
  expireLe: Date,
  fuseau: string,
  now: Date,
  paliersGrace: readonly number[],
): number | null {
  const dernierPalier = paliersGrace.reduce<number | null>((max, n) => (max === null || n > max ? n : max), null)
  if (dernierPalier === null || expireLe.getTime() > now.getTime()) return null
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(fuseau)
  if (!dansFenetre(local, ABONNEMENT_RAPPEL_HEURE_LOCALE, ABONNEMENT_RAPPEL_RATTRAPAGE_HEURES)) return null
  if (now.getTime() >= graceJusquauDe(expireLe, dernierPalier, fuseau).getTime()) return null
  const dernierJourPaye = Temporal.Instant
    .fromEpochMilliseconds(expireLe.getTime() - DERNIER_INSTANT_PAYE_MS)
    .toZonedDateTimeISO(fuseau)
    .toPlainDate()
  const aujourdhui = local.toPlainDate()
  // Le palier « dernier jour » (étiqueté G) tombe le dernier jour de grâce EFFECTIF (G, ou G - 1 si le 9 h du jour G suit
  // la fin de la grâce) ; un palier antérieur qui serait la veille de ce jour est retiré (jamais deux jours de suite).
  const dernierJour = dernierJourGraceEffectif(expireLe, dernierPalier, fuseau)
  return paliersGrace.find((jours) => {
    if (jours === dernierPalier) return dernierJourPaye.add({ days: dernierJour }).equals(aujourdhui)
    return jours <= dernierJour - RAPPELS_ECART_MIN_JOURS && dernierJourPaye.add({ days: jours }).equals(aujourdhui)
  }) ?? null
}

/**
 * Constat de fin d'abonnement payé dû à cet instant ? PURE. Fenêtre : de l'instant prévu (`instantConstatAbonnement`)
 * jusqu'à `CONSTAT_ABONNEMENT_PEREMPTION_JOURS` jours après (rattrapage d'un worker arrêté ; au-delà, jamais de constat en
 * retard de plusieurs jours).
 */
export function constatDu(expireLe: Date, fuseau: string, now: Date, graceJours: number): boolean {
  const prevu = instantConstatAbonnement(expireLe, graceJours, fuseau).getTime()
  if (now.getTime() < prevu || now.getTime() > prevu + CONSTAT_ABONNEMENT_PEREMPTION_JOURS * JOUR_MS) return false
  // Le jour prévu, dès l'instant prévu ; les jours suivants (rattrapage), seulement dans la fenêtre locale de 9 h à 15 h :
  // jamais de constat la nuit après une panne du worker ou une baisse à chaud de `grace_jours`.
  const zone = normaliserFuseau(fuseau)
  const local = Temporal.Instant.fromEpochMilliseconds(now.getTime()).toZonedDateTimeISO(zone)
  const jourPrevu = Temporal.Instant.fromEpochMilliseconds(prevu).toZonedDateTimeISO(zone).toPlainDate()
  return local.toPlainDate().equals(jourPrevu)
    || dansFenetre(local, ABONNEMENT_RAPPEL_HEURE_LOCALE, ABONNEMENT_RAPPEL_RATTRAPAGE_HEURES)
}

interface LigneAbonnement {
  id: string
  expireLe: Date
  origine: string
  fuseau: string
  email: string
  emailContact: string | null
}

/** Un lot d'abonnements (curseur sur `id`) : même forme pour les deux balayages. */
async function lireLot(database: Database, condition: SQL | undefined, curseur: string): Promise<LigneAbonnement[]> {
  return database
    .select({
      id: abonnements.id,
      expireLe: abonnements.expireLe,
      origine: abonnements.origine,
      fuseau: users.fuseau,
      email: users.email,
      emailContact: vitrines.emailContact,
    })
    .from(abonnements)
    .innerJoin(users, eq(users.id, abonnements.userId))
    .leftJoin(vitrines, eq(vitrines.userId, users.id))
    .where(and(condition, gt(abonnements.id, curseur)))
    .orderBy(asc(abonnements.id))
    .limit(PLANIFICATION_LOT_UTILISATEURS)
}

function evenementTransactionnel(
  ligne: LigneAbonnement,
  type: ScheduledEmailEvent['type'],
  occurrence: string,
  now: Date,
): ScheduledEmailEvent {
  return {
    entiteType: 'abonnement',
    entiteId: ligne.id,
    type,
    occurrence,
    prochaineTentative: now,
    categorie: 'transactionnel',
    creeLe: now,
  }
}

/**
 * Pose les rappels dus à `now`. Balayage 1 : abonnements non échus dont l'échéance est proche (index
 * `abonnements_expire_le_idx`), calendrier `config.avantEcheanceJours` (l'essai garde `ESSAI_RAPPELS_JOURS`).
 * Balayage 2 (R1) : abonnements échus récemment, hors essai : rappels de grâce `G{n}` et constat `FIN`. Un compte sans
 * destinataire (e-mail temporaire sans e-mail de contact) est ignoré. Un fuseau invalide est écarté et compté.
 */
export async function planifierRappelsAbonnement(
  now: Date,
  database: Database = db,
): Promise<RappelsAbonnementResultat> {
  // Lues UNE fois par passage ; `lireCalendrierRappels` ne lève jamais (repli sur le code). Écart connu : ces deux lectures
  // passent par le `db` global (cache de 5 s de la configuration, `Reglages`), pas par `database` injecté : seules les
  // requêtes d'abonnements suivent le paramètre. Un test qui injecte une autre base doit y poser le même réglage.
  const calendrier = await lireCalendrierRappels()
  const graceJours = await lireGraceJours()
  const fuseauxInvalides = new Set<string>()

  // Balayage 1 : avant l'échéance.
  const plusLointain = Math.max(...calendrier.avantEcheanceJours, ...ESSAI_RAPPELS_JOURS)
  const horizon = new Date(now.getTime() + (plusLointain + MARGE_BALAYAGE_JOURS) * JOUR_MS)
  let rappels = 0
  let curseur = ''
  for (;;) {
    const lot = await lireLot(database, and(gt(abonnements.expireLe, now), lte(abonnements.expireLe, horizon)), curseur)

    const evenements: ScheduledEmailEvent[] = []
    // E1 : constat de fin d'essai, posé au dernier jour (J0) en filet de sécurité (essai prolongé par l'administrateur :
    // nouvelle fin donc nouvelle occurrence). Idempotent ; non compté dans `rappels` (ce ne sont pas des rappels).
    const constats: ScheduledEmailEvent[] = []
    for (const ligne of lot) {
      if (!isValidTimeZone(ligne.fuseau)) {
        fuseauxInvalides.add(ligne.fuseau)
        continue
      }
      const paliers = ligne.origine === ORIGINE_ESSAI ? ESSAI_RAPPELS_JOURS : calendrier.avantEcheanceJours
      const jours = rappelDu(ligne.expireLe, ligne.fuseau, now, paliers)
      if (jours === null || resolveRecipient(ligne.emailContact, ligne.email) === null) continue
      evenements.push(evenementTransactionnel(ligne, TYPE_RAPPEL_ABONNEMENT, construireOccurrenceRappel(jours, ligne.expireLe), now))
      if (ligne.origine === ORIGINE_ESSAI && jours === 0) constats.push(evenementConstat(ligne.id, ligne.expireLe, now, ligne.fuseau))
    }
    if (constats.length > 0) await database.transaction((tx) => insertScheduledEmailEvents(tx, constats))
    if (evenements.length > 0) {
      rappels += await database.transaction((tx) => insertScheduledEmailEvents(tx, evenements))
    }
    const dernier = lot.at(-1)
    if (dernier === undefined || lot.length < PLANIFICATION_LOT_UTILISATEURS) break
    curseur = dernier.id
  }

  // Balayage 2 (R1) : abonnements échus, hors essai. Borne basse : grâce + dernier jour + péremption du constat + marge.
  const paliersGrace = paliersGraceEffectifs(calendrier.graceApresJours, graceJours)
  const remonteeJours = graceJours + JOURS_JUSQU_AU_CONSTAT + CONSTAT_ABONNEMENT_PEREMPTION_JOURS + MARGE_BALAYAGE_JOURS
  const plancher = new Date(now.getTime() - remonteeJours * JOUR_MS)
  let rappelsGrace = 0
  let constatsPoses = 0
  curseur = ''
  for (;;) {
    const lot = await lireLot(
      database,
      and(lte(abonnements.expireLe, now), gt(abonnements.expireLe, plancher), ne(abonnements.origine, ORIGINE_ESSAI)),
      curseur,
    )

    const graces: ScheduledEmailEvent[] = []
    const fins: ScheduledEmailEvent[] = []
    for (const ligne of lot) {
      if (!isValidTimeZone(ligne.fuseau)) {
        fuseauxInvalides.add(ligne.fuseau)
        continue
      }
      const jours = rappelGraceDu(ligne.expireLe, ligne.fuseau, now, paliersGrace)
      const constat = constatDu(ligne.expireLe, ligne.fuseau, now, graceJours)
      if ((jours === null && !constat) || resolveRecipient(ligne.emailContact, ligne.email) === null) continue
      if (jours !== null) {
        graces.push(evenementTransactionnel(ligne, RAPPEL_GRACE_EMAIL_TYPE, construireOccurrenceGrace(jours, ligne.expireLe), now))
      }
      if (constat) {
        fins.push(evenementTransactionnel(ligne, CONSTAT_ABONNEMENT_EMAIL_TYPE, construireOccurrenceConstat(ligne.expireLe), now))
      }
    }
    if (graces.length > 0) rappelsGrace += await database.transaction((tx) => insertScheduledEmailEvents(tx, graces))
    if (fins.length > 0) constatsPoses += await database.transaction((tx) => insertScheduledEmailEvents(tx, fins))
    const dernier = lot.at(-1)
    if (dernier === undefined || lot.length < PLANIFICATION_LOT_UTILISATEURS) break
    curseur = dernier.id
  }
  return { rappels, rappelsGrace, constats: constatsPoses, fuseauxInvalides }
}
