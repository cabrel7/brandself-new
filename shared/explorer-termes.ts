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

/**
 * Abréviations et variantes courantes. Elles complètent les synonymes de MÉTIERS (table `explorer_synonymes`) pour les mots qui n'en sont pas
 * (« maths », « resto »). `courtes` : reconnues en mot ENTIER seulement (« prof » ne trouve pas « professionnel ») ; `longues` : la première remplace
 * l'abréviation pour reconnaître un métier. Tout est normalisé (minuscules, sans accents).
 */
export const VARIANTES_TERMES: ReadonlyArray<{ courtes: readonly string[], longues: readonly string[] }> = [
  { courtes: ['math', 'maths'], longues: ['mathematique'] },
  { courtes: ['info'], longues: ['informatique'] },
  { courtes: ['compta'], longues: ['comptabilite', 'comptable'] },
  { courtes: ['resto', 'restos', 'restau'], longues: ['restaurant'] },
  { courtes: ['prof', 'profs'], longues: ['professeur', 'enseignant'] },
  { courtes: ['ordi', 'ordis'], longues: ['ordinateur'] },
  { courtes: ['appart', 'apparts'], longues: ['appartement'] },
  { courtes: ['immo'], longues: ['immobilier'] },
  { courtes: ['deco'], longues: ['decoration', 'decorateur', 'decoratrice'] },
  { courtes: ['clim'], longues: ['climatisation', 'climatiseur'] },
  { courtes: ['pub', 'pubs'], longues: ['publicite'] },
  { courtes: ['elec'], longues: ['electricite', 'electricien'] },
  { courtes: ['meca', 'mecano'], longues: ['mecanicien', 'mecanique'] },
  { courtes: ['frigo', 'frigos'], longues: ['refrigerateur'] },
  { courtes: ['kine', 'kines'], longues: ['kinesitherapeute', 'kinesitherapie'] },
  { courtes: ['gyneco'], longues: ['gynecologue', 'gynecologie'] },
  { courtes: ['veto'], longues: ['veterinaire'] },
  { courtes: ['dev'], longues: ['developpeur', 'developpement'] },
  { courtes: ['trad'], longues: ['traduction', 'traducteur'] },
  { courtes: ['reno'], longues: ['renovation'] },
]

/** Écriture à chercher pour un mot : `entier` = le mot exact, sinon n'importe où dans le texte. */
export interface FormeTerme { texte: string, entier: boolean }

/** Toutes les écritures d'un mot normalisé, la sienne d'abord : « maths » donne aussi « mathematique », et l'inverse. */
export function formesDuMot(mot: string): FormeTerme[] {
  const abreviation = VARIANTES_TERMES.find((v) => v.courtes.includes(mot))
  if (abreviation !== undefined) {
    return [...abreviation.courtes.map((texte) => ({ texte, entier: true })), ...abreviation.longues.map((texte) => ({ texte, entier: false }))]
  }
  const complet = VARIANTES_TERMES.find((v) => v.longues.some((longue) => mot === longue || mot === `${longue}s`))
  return [{ texte: mot, entier: false }, ...(complet?.courtes ?? []).map((texte) => ({ texte, entier: true }))]
}

/** Le terme avec ses abréviations développées (« prof de maths » donne « professeur de mathematique ») : sert à reconnaître un métier, jamais à afficher. */
export function developperTerme(terme: string): string {
  return terme.split(' ').map((mot) => VARIANTES_TERMES.find((v) => v.courtes.includes(mot))?.longues[0] ?? mot).join(' ')
}
