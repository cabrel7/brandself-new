// R1 (docs/specs/R1-rappels-grace.md §2) : contrats partagés des rappels de fin d'abonnement payé et de grâce.
// Constantes, types et une fonction pure. Le schéma Zod de la configuration vit dans shared/schemas/admin-versions.ts
// (`schemaValeursRappels`).
import { ABONNEMENT_RAPPELS_JOURS } from './plans'

/** Catégorie A5 de la version (`configuration_versions.categorie`) et clé unique de cette catégorie (CHECK de 0037). */
export const RAPPELS_CATEGORIE = 'rappels'
export const RAPPELS_CLE_CONFIG = 'abonnement'
/** Identifiant de version renvoyé quand la configuration vient du code (ligne invalide ou base illisible). */
export const RAPPELS_VERSION_CODE = 'code'

/** Types d'outbox (transactionnels, e-mails de service). Source unique : shared/jobs.ts les référence. */
export const RAPPEL_GRACE_EMAIL_TYPE = 'abonnement_grace_rappel'
export const CONSTAT_ABONNEMENT_EMAIL_TYPE = 'abonnement_constat'

/** Préfixes d'occurrence : `G{n}:{expire ISO}` (grâce) et `FIN:{expire ISO}` (constat). */
export const OCCURRENCE_GRACE_PREFIXE = 'G'
export const OCCURRENCE_CONSTAT_PREFIXE = 'FIN:'

/** Bornes de la configuration : jours de 0 à 30, 5 paliers au plus par liste, 2 jours au moins entre deux rappels. */
export const RAPPELS_JOURS_MAX = 30
export const RAPPELS_PALIERS_MAX = 5
export const RAPPELS_ECART_MIN_JOURS = 2
/** Jours : un constat non envoyé plus de 3 jours après l'instant prévu est périmé. */
export const CONSTAT_ABONNEMENT_PEREMPTION_JOURS = 3
/** Durée de grâce (jours) à partir de laquelle des rappels de grâce sont posés ; en dessous (0 et 1), seul l'e-mail de fin part. */
export const RAPPELS_GRACE_MIN_AVEC_RAPPELS = 2

/** Valeurs d'une version `rappels`. Structurellement égal à `ValeursRappels` (schemas/admin-versions.ts). */
export interface ConfigRappels {
  /** Jours avant la dernière journée payée, du plus éloigné au plus proche (J-7, J-3, J0). */
  avantEcheanceJours: number[]
  /** Jours après la fin de la période payée (J+1, J+4), du plus proche au plus éloigné. */
  graceApresJours: number[]
}

/** Repli et valeurs de la version 1 seedée (migration 0037). */
export const RAPPELS_DEFAUT: ConfigRappels = {
  avantEcheanceJours: [...ABONNEMENT_RAPPELS_JOURS],
  graceApresJours: [1, 4],
}

/**
 * Paliers de grâce effectifs pour une durée de grâce `graceJours` (G) : les jours de la configuration au plus égaux à
 * `G - RAPPELS_ECART_MIN_JOURS` (jamais deux jours de suite avec le dernier jour), puis le dernier jour G si G >= 1.
 * Trié, sans doublon, jamais supérieur à G. G = 0 : aucun rappel de grâce. G = 1 : aucun non plus (R1, décision du
 * propriétaire) : l'abonné a déjà reçu J0 la veille du premier jour de grâce, et l'e-mail de fin suit le lendemain du
 * dernier jour : un rappel de grâce ferait trois jours d'e-mails d'affilée.
 */
export function paliersGraceEffectifs(graceApresJours: readonly number[], graceJours: number): number[] {
  if (!Number.isInteger(graceJours) || graceJours < RAPPELS_GRACE_MIN_AVEC_RAPPELS) return []
  const limite = graceJours - RAPPELS_ECART_MIN_JOURS
  const paliers = new Set<number>(graceApresJours.filter((n) => Number.isInteger(n) && n >= 1 && n <= limite))
  paliers.add(graceJours)
  return [...paliers].sort((a, b) => a - b)
}
