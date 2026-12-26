/**
 * Explorer : comparaison des métiers écrits librement (féminin, pluriel, ponctuation). Fonctions pures, importables côté serveur et côté application.
 */
import { normaliserTerme } from './explorer'

/**
 * Terminaisons ramenées à une forme commune, dans cet ordre. Source unique : `sqlRacineTerme` (server/services/explorer/pertinence.ts) applique la même
 * liste en SQL (syntaxe commune à JavaScript et à PostgreSQL, hors fin de mot : `\b` ici, `\M` là-bas).
 */
export const TERMINAISONS_METIER: ReadonlyArray<readonly [motif: string, remplacement: string]> = [
  ['([a-z0-9]{3})s', '$1'],
  ['euse', 'eur'],
  ['trice', 'teur'],
  ['iere', 'ier'],
  ['ienne', 'ien'],
  ['ante', 'ant'],
  ['cate', 'cat'],
]

/** Mots de liaison : ils ne disent rien du métier cherché. */
const MOTS_DE_LIAISON: ReadonlySet<string> = new Set([
  'a', 'au', 'aux', 'chez', 'd', 'dans', 'de', 'des', 'du', 'en', 'et', 'l', 'la', 'le', 'les', 'ou', 'par', 'pour', 'pres', 'sur', 'un', 'une', 'vers',
])
export function estMotDeLiaison(mot: string): boolean {
  return MOTS_DE_LIAISON.has(mot)
}

/** « Coiffeuses » et « coiffeur » donnent « coiffeur » ; « Expert-comptable » donne « expert comptable ». Sert à comparer, JAMAIS à afficher. */
export function racineTerme(terme: string): string {
  const mots = normaliserTerme(terme).replace(/[^a-z0-9]+/g, ' ').trim()
  return TERMINAISONS_METIER.reduce((texte, [motif, remplacement]) => texte.replace(new RegExp(`${motif}\\b`, 'g'), remplacement), mots)
}
