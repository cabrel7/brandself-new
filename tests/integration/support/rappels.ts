import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { REGLAGE_CLES } from '../../../shared/reglages'
import { RAPPELS_CLE_CONFIG, RAPPEL_GRACE_EMAIL_TYPE, CONSTAT_ABONNEMENT_EMAIL_TYPE } from '../../../shared/rappels-abonnement'
import { db } from '../../../server/utils/db'
import { poserAbonnementOrigine } from './admin-a3'
import { poserReglage } from './admin-a4'
import { insererPaiement } from './abonnements'
import { moduleLectureConfiguration, moduleOffrir, moduleProlongation } from './essai'
import { creerPro, lireOutbox, utc } from './notifications'
import type { ProOptions } from './notifications'
import { modulesPlanification } from './planification'

// Aides communes des tests d'intégration R1 (rappels de fin d'abonnement payé et de grâce, docs/specs/R1-rappels-grace.md).
// Règles : état de départ par insertions DIRECTES, comportement prouvé par les services RÉELS (planificateur, pipeline d'envoi de
// l'outbox, prolongation, offre de jours) contre la VRAIE base ; seuls l'horloge (argument `now`) et le transport sont factices.
//
// Exemple de référence de la spec (§5) : Africa/Douala (UTC+1), origine `paiement`, `expire_le = 2026-12-11T23:00:00Z`
// (dernier jour payé : 11 décembre), grâce de 7 jours (12 au 18 décembre), `graceJusquau = 2026-12-18T23:00:00Z`,
// « 9 h locale » = 08:00Z.

export const EXPIRE_REF = new Date('2026-12-11T23:00:00.000Z')
export const ISO_REF = EXPIRE_REF.toISOString()
export const TYPE_GRACE = RAPPEL_GRACE_EMAIL_TYPE
export const TYPE_CONSTAT = CONSTAT_ABONNEMENT_EMAIL_TYPE

export type OrigineAbonnement = 'paiement' | 'offert' | 'admin' | 'essai'

export interface AbonneRappelsOptions extends ProOptions {
  origine?: OrigineAbonnement
  expire?: Date
  /** Dernière période payée (ligne `paiements` réelle rattachée à l'abonnement) : pilote la période présélectionnée du lien. */
  periode?: 1 | 3 | 12
}

/** Compte professionnel (résumés coupés pour isoler les lignes d'abonnement) et son abonnement échu ou à venir. */
export async function abonneRappels(options: AbonneRappelsOptions = {}) {
  const { origine, expire, periode, ...profil } = options
  const pro = await creerPro({ emailHebdo: false, emailRappelJour: false, ...profil })
  const paiement = periode === undefined ? null : await insererPaiement(pro.user.id, { statut: 'reussi', periodeMois: periode })
  const abonnement = await poserAbonnementOrigine(pro.user.id, expire ?? EXPIRE_REF, {
    origine: origine ?? 'paiement',
    dernierPaiementId: paiement?.id ?? null,
  })
  return { pro, abonnement }
}

export async function planifier(instant: string) {
  const { planifierNotifications } = await modulesPlanification()
  return planifierNotifications(utc(instant))
}

/** Occurrences des lignes d'un type donné (toutes entités), triées. */
export async function occurrencesDe(type: typeof TYPE_GRACE | typeof TYPE_CONSTAT | 'abonnement_rappel'): Promise<string[]> {
  return (await lireOutbox({ type })).map((l) => l.occurrence).sort()
}

/**
 * Passe le planificateur à chaque instant donné (dans l'ordre) et note, pour chaque jour UTC, les occurrences de grâce et de
 * constat NOUVELLEMENT posées. Aucune doublure : la base est celle du planificateur.
 */
export async function poseesParInstant(instants: readonly string[]): Promise<Record<string, string[]>> {
  const connues = new Set<string>()
  const resultat: Record<string, string[]> = {}
  for (const instant of instants) {
    await planifier(instant)
    const nouvelles = [...(await lireOutbox({ type: TYPE_GRACE })), ...(await lireOutbox({ type: TYPE_CONSTAT }))]
      .map((l) => l.occurrence)
      .filter((o) => !connues.has(o))
      .sort()
    for (const o of nouvelles) connues.add(o)
    if (nouvelles.length > 0) resultat[instant.slice(0, 10)] = nouvelles
  }
  return resultat
}

/** Un passage par jour, à 9 h locale de Douala (08:00Z), du `debut` à `fin` inclus (jours de décembre 2026). */
export function joursDecembre(debut: number, fin: number): string[] {
  return Array.from({ length: fin - debut + 1 }, (_, i) => `2026-12-${String(debut + i).padStart(2, '0')}T08:00:00.000Z`)
}

/** Durée de grâce réglée (réglage A4 `abonnement.grace_jours`, ligne réelle ; le cache du processus est vidé). */
export async function fixerGrace(jours: number, auteurId: string): Promise<void> {
  await poserReglage(REGLAGE_CLES.abonnementGraceJours, jours, auteurId)
}

// ---------------------------------------------------------------------------------------------
// Versions A5 `rappels` posées directement (état de départ). Les lignes portent `cree_par = 'test-r1'` : `restaurerConfiguration()`
// (support/admin-a5.ts) les supprime et remet la version 1 seedée (migration 0037) à `active`.
// ---------------------------------------------------------------------------------------------

let numeroVersion = 100

/** Remplace la version `rappels` active par une nouvelle version active portant ces valeurs (valides OU non : la base ne contrôle que « objet JSON »). */
export async function poserVersionRappels(valeurs: unknown): Promise<string> {
  numeroVersion += 1
  const id = `r1-test-rappels-${randomUUID().slice(0, 12)}`
  await db.transaction(async (tx) => {
    await tx.execute(sql`UPDATE configuration_versions SET statut = 'remplacee' WHERE categorie = 'rappels' AND cle = ${RAPPELS_CLE_CONFIG} AND statut = 'active'`)
    await tx.execute(sql`
      INSERT INTO configuration_versions (id, categorie, cle, numero, valeurs, statut, effective_a, motif, cree_par)
      VALUES (${id}, 'rappels', ${RAPPELS_CLE_CONFIG}, ${numeroVersion}, ${JSON.stringify(valeurs)}::jsonb, 'active', ${'2026-01-01T00:00:00Z'}::timestamptz, ${'Version de test R1'}, ${'test-r1'})`)
  })
  const { viderCacheConfiguration } = await moduleLectureConfiguration()
  viderCacheConfiguration()
  return id
}

// ---------------------------------------------------------------------------------------------
// Écritures réelles de l'abonnement après la pose d'une ligne : renouvellement par paiement, jours offerts.
// ---------------------------------------------------------------------------------------------

/** Paiement confirmé : la VRAIE fonction de prolongation (celle du webhook), sur une ligne `paiements` réelle. */
export async function prolongerParPaiement(userId: string, now: Date, mois = 1) {
  const { prolonger } = await moduleProlongation()
  const paiement = await insererPaiement(userId)
  return db.transaction((tx) => prolonger(tx, userId, mois, now, paiement.id))
}

/** Jours offerts par l'administration : le VRAI service `offrirJours`. */
export async function offrirParAdmin(userId: string, jours: number, now: Date) {
  const { offrirJours } = await moduleOffrir()
  return db.transaction((tx) => offrirJours(tx, userId, jours, now))
}
