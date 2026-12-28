// Explorer : pertinence d'une recherche. Chaque vitrine reçoit le rang de sa MEILLEURE correspondance : personne qui porte ce nom, métier affiché, catégorie du
// même nom, synonyme, métier voisin, puis texte (nom, accroche, ville, services). Le rang trie ; la rotation du jour ne départage que les égalités. Aucun
// critère de plan. Une simple ressemblance n'est pas un résultat : au mieux une suggestion (suggestion.ts).
import { and, or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { vitrines } from '../../../shared/db/schema'
import { EXPLORER_RECHERCHE_MIN } from '../../../shared/explorer'
import { TERMINAISONS_METIER, developperTerme, estMotDeLiaison, formesDuMot, racineTerme } from '../../../shared/explorer-termes'
import { db } from '../../utils/db'

/** Nombre maximal de mots exigés (au-delà, les suivants sont ignorés : requête bornée). */
const MOTS_MAX = 6
/** Catégories retenues au plus pour une recherche. */
const CATEGORIES_MAX = 50
/** Un nom de métier plus court ne se cherche pas à l'intérieur d'une phrase. */
const METIER_LONGUEUR_MIN = 3
/**
 * Ressemblance (trigrammes, 0 à 1) à partir de laquelle une saisie est la faute de frappe d'un métier : « fotographe » / « photographe » = 0,53. En dessous,
 * ce sont deux mots différents (« massage » / « mariage » = 0,33, « chauffeur » / « coiffeur » = 0,36).
 */
const SEUIL_FAUTE_DE_FRAPPE = 0.5
/** Longueur à partir de laquelle le début d'un mot suffit à le reconnaître. */
const PREFIXE_LONGUEUR_MIN = 5
/** Une saisie de plus de mots n'est pas un nom de personne. */
const NOM_MOTS_MAX = 8

/** Échappe `\`, `%` et `_` : la saisie est lue littéralement par LIKE / ILIKE (échappement par défaut `\`). */
export function echapperLike(saisie: string): string {
  return saisie.replace(/[\\%_]/g, (c) => `\\${c}`)
}

/** Un texte réduit à ses mots : minuscules, sans accents ni ponctuation, un espace entre deux mots. */
export function sqlMots(texte: SQL): SQL {
  return sql`btrim(regexp_replace(lower(f_unaccent(${texte})), '[^a-z0-9]+', ' ', 'g'))`
}

/** Jumeau SQL de `racineTerme` (shared/explorer-termes.ts), prouvé égal par explorer-api-recherche-justesse.test.ts. */
export function sqlRacineTerme(texte: SQL): SQL {
  return TERMINAISONS_METIER.reduce((sortie, [motif, remplacement]) => sql`regexp_replace(${sortie}, ${`${motif}\\M`}::text, ${remplacement.replace('$', '\\')}::text, 'g')`, sqlMots(texte))
}

/** `phrase` contient `mots`, en mots entiers. Les deux côtés sont des racines (lettres, chiffres, espaces) : aucun joker possible. */
export function sqlContientMots(phrase: SQL, mots: SQL): SQL {
  return sql`(' ' || ${phrase} || ' ') LIKE ('% ' || ${mots} || ' %')`
}

/**
 * `mots` (un texte réduit par `sqlMots`) reprend ce mot, au pluriel près, ou l'une de ses variantes. À partir de PREFIXE_LONGUEUR_MIN lettres, le début d'un mot suffit
 * (« photo » reprend « photographie ») ; plus court, il trompe (« visa » n'est pas « visage », « site » n'est pas dans « visite »).
 */
export function sqlReprendMot(mots: SQL, mot: string): SQL {
  const lettres = mot.replace(/[^a-z0-9]+/g, ' ').trim()
  const singulier = lettres.replace(/s$/, '')
  const formes = [
    ...formesDuMot(lettres),
    { texte: racineTerme(lettres), entier: false },
    { texte: singulier, entier: false },
  ].filter(({ texte }) => texte !== '')
  const motifs = new Set(formes.flatMap(({ texte, entier }) => (!entier && texte.length >= PREFIXE_LONGUEUR_MIN ? [`% ${texte}%`] : [`% ${texte} %`, `% ${texte}s %`])))
  return motifs.size === 0 ? sql`false` : sql`(${sql.join([...motifs].map((motif) => sql`(' ' || ${mots} || ' ') LIKE ${motif}`), sql` OR `)})`
}

/** Mots cherchés, sans les mots de liaison (sauf s'il n'y a qu'eux). */
export function motsUtiles(terme: string): string[] {
  const mots = terme.split(' ').filter((mot) => mot.length >= EXPLORER_RECHERCHE_MIN)
  const pleins = mots.filter((mot) => !estMotDeLiaison(mot))
  const retenus = (pleins.length > 0 ? pleins : mots).slice(0, MOTS_MAX)
  return retenus.length === 0 ? [terme] : retenus
}

// `type` (pas `interface`) : `db.execute<T>` exige un `Record<string, unknown>`, qu'une interface ne satisfait pas.
type LigneCategorie = { id: string, slug: string, libelle: string, racine: string, meme_libelle: boolean, meme_synonyme: boolean, cite: string | null, contient: boolean, score: number }
/** `faute` : métier reconnu malgré une faute de frappe. */
type Lien = 'libelle' | 'synonyme' | 'faute' | 'voisin'
export interface CategorieTrouvee { id: string, slug: string, libelle: string, racine: string, lien: Lien }

/**
 * Catégories actives liées au terme, les plus sûres d'abord. La ressemblance (trigramme) ne sert qu'à pardonner une faute de frappe (SEUIL_FAUTE_DE_FRAPPE) :
 * dès qu'un métier est reconnu, ceux qui lui ressemblent seulement (« graphiste » pour « photographe ») sont écartés.
 */
export async function trouverCategories(terme: string): Promise<CategorieTrouvee[]> {
  const racine = racineTerme(terme)
  const contient = `%${echapperLike(terme)}%`
  const { rows } = await db.execute<LigneCategorie>(sql`
    WITH termes AS (
      SELECT id AS categorie_id, true AS est_libelle, lower(f_unaccent(libelle)) AS terme, ${sqlRacineTerme(sql`libelle`)} AS racine FROM explorer_categories
      UNION ALL
      SELECT categorie_id, false, terme_normalise, ${sqlRacineTerme(sql`terme_normalise`)} FROM explorer_synonymes
    ), juges AS (
      SELECT t.*, (length(t.racine) >= ${METIER_LONGUEUR_MIN} AND ${sqlContientMots(sql`${racine}::text`, sql`t.racine`)}) AS cite,
             t.terme ILIKE ${contient} AS contient, similarity(t.terme, ${terme}) AS score
      FROM termes t
    )
    SELECT c.id, c.slug, c.libelle, max(j.racine) FILTER (WHERE j.est_libelle) AS racine,
           bool_or(j.est_libelle AND j.racine = ${racine}) AS meme_libelle, bool_or(j.racine = ${racine}) AS meme_synonyme,
           (array_agg(j.racine ORDER BY length(j.racine) DESC) FILTER (WHERE j.cite))[1] AS cite,
           bool_or(j.contient) AS contient, max(j.score)::float AS score
    FROM explorer_categories c JOIN juges j ON j.categorie_id = c.id
    WHERE c.actif
    GROUP BY c.id
    HAVING bool_or(j.racine = ${racine} OR j.cite OR j.contient OR j.score >= ${SEUIL_FAUTE_DE_FRAPPE}::real)
    ORDER BY score DESC, c.niveau DESC, c.ordre, c.id`)

  const exact = rows.some((l) => l.meme_synonyme)
  // Sans égalité, le métier cité dans la phrase (« photographe mariage ») : le nom le plus long est le plus précis.
  const plusLong = exact ? 0 : Math.max(0, ...rows.map((l) => l.cite?.length ?? 0))
  const lienDe = (l: LigneCategorie): Lien | null => {
    if (l.meme_libelle) return 'libelle'
    if (l.meme_synonyme) return 'synonyme'
    if (plusLong > 0 && l.cite?.length === plusLong) return l.cite === l.racine ? 'libelle' : 'synonyme'
    if (l.contient || (!exact && l.cite !== null)) return 'voisin'
    return null
  }
  const juges = rows.map((l) => ({ id: l.id, slug: l.slug, libelle: l.libelle, racine: l.racine, lien: lienDe(l) }))
  const surs = juges.filter((c): c is CategorieTrouvee => c.lien !== null)
  const retenues = surs.length > 0 ? surs : juges.map((c): CategorieTrouvee => ({ ...c, lien: 'faute' }))
  const poids: Record<Lien, number> = { libelle: 0, synonyme: 1, faute: 2, voisin: 3 }
  return retenues.sort((a, b) => poids[a.lien] - poids[b.lien]).slice(0, CATEGORIES_MAX)
}

/** Vitrines rattachées à l'une de ces catégories ou à leurs descendantes. */
export function sqlSousArbreDe(ids: string[]): SQL {
  return sql`${vitrines.explorerMetierId} IN (
    WITH RECURSIVE sous AS (
      SELECT id FROM explorer_categories WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})
      UNION ALL
      SELECT c.id FROM explorer_categories c JOIN sous ON c.parent_id = sous.id
    ) SELECT id FROM sous)`
}

/** `texte` (minuscules, sans accents) contient le mot ou l'une de ses variantes. */
function sqlContientForme(texte: SQL, mot: string): SQL {
  return sql.join(formesDuMot(mot).map((forme) => (forme.entier ? sqlContientMots(sqlMots(texte), sql`${forme.texte}::text`) : sql`${texte} ILIKE ${`%${echapperLike(forme.texte)}%`}`)), sql` OR `)
}

/** Tous les mots se trouvent dans le nom, le métier, l'accroche, la ville ou le titre d'un service actif. */
export function sqlDansTexte(terme: string): SQL {
  return sql.join(motsUtiles(terme).map((mot) => sql`(${sqlContientForme(sql`${vitrines.explorerTexte}`, mot)}
      OR EXISTS (SELECT 1 FROM services ext WHERE ext.vitrine_id = ${vitrines.id} AND ext.actif AND (${sqlContientForme(sql`lower(f_unaccent(ext.titre))`, mot)})))`), sql` AND `)
}

/** Le prénom et le nom contiennent TOUS les mots de la saisie, en mots entiers : la personne cherchée, quel que soit le sens de ces mots par ailleurs. */
export function sqlPorteLeNom(saisie: string): SQL | undefined {
  const mots = saisie.match(/[a-z0-9]+/g) ?? []
  if (mots.length === 0 || mots.length > NOM_MOTS_MAX) return undefined
  const nom = sqlMots(sql`${vitrines.prenom} || ' ' || ${vitrines.nom}`)
  return sql`(${sql.join(mots.map((mot) => sqlContientMots(nom, sql`${mot}::text`)), sql` AND `)})`
}

/** Rang de la première condition vérifiée (0 = la meilleure) ; une condition absente garde son rang. */
export function sqlRang(niveaux: ReadonlyArray<SQL | undefined>): SQL {
  const cas = niveaux.flatMap((condition, rang) => (condition === undefined ? [] : [sql`WHEN ${condition} THEN ${sql.raw(String(rang))}`]))
  const dernier = sql.raw(String(niveaux.length))
  return cas.length === 0 ? sql`${dernier}` : sql`(CASE ${sql.join(cas, sql` `)} ELSE ${dernier} END)`
}

export interface TermesCherches {
  /** Ce qui est cherché, normalisé : la saisie, sans le lieu qui y est écrit. */
  terme: string
  /** La saisie entière, normalisée : le nom d'une personne peut contenir un nom de lieu (« Victoria Ngo »). */
  saisie: string
  /** Le lieu écrit ne sert pas de filtre (« partout », lieu envoyé) : la saisie entière est cherchée aussi, et passe avant le reste. */
  saisieAussi: boolean
}

export interface Pertinence {
  /** Vitrines trouvées (sans la visibilité, ajoutée par la liste). */
  condition: SQL
  /** Rang de la meilleure correspondance, 0 = la meilleure. */
  rang: SQL
  /** Vitrines dont c'est le métier : affiché, ou rattaché à un métier reconnu. Leurs services répondent tous à la recherche. */
  duMetier: SQL | undefined
  categories: CategorieTrouvee[]
}

export async function evaluerPertinence({ terme, saisie, saisieAussi }: TermesCherches): Promise<Pertinence> {
  const developpe = developperTerme(terme)
  const categories = await trouverCategories(developpe)
  const metierAffiche = sqlRacineTerme(sql`${vitrines.metier}`)
  const tousLesMots = racineTerme(developpe).split(' ').filter((mot) => mot !== '' && !estMotDeLiaison(mot)).slice(0, MOTS_MAX)
  const reconnues = categories.filter((c) => c.lien !== 'voisin')
  const deCategorie = (lien: Lien): SQL | undefined => {
    const ids = categories.filter((c) => c.lien === lien).map((c) => c.id)
    return ids.length === 0 ? undefined : sqlSousArbreDe(ids)
  }
  const duMetier: Array<SQL | undefined> = [
    // Le métier affiché dit tout ce qui est cherché.
    tousLesMots.length === 0 ? undefined : and(...tousLesMots.map((mot) => sqlContientMots(metierAffiche, sql`${mot}::text`))),
    // Le métier affiché porte le nom du métier reconnu (« coiffure » : un coiffeur avant un barbier).
    or(...reconnues.map((c) => sqlContientMots(metierAffiche, sql`${c.racine}::text`))),
    // La catégorie de la vitrine : même nom, synonyme, puis nom mal écrit.
    deCategorie('libelle'),
    deCategorie('synonyme'),
    deCategorie('faute'),
  ]
  const niveaux: Array<SQL | undefined> = [
    sqlPorteLeNom(saisie),
    saisieAussi ? sql`(${sqlDansTexte(saisie)})` : undefined,
    terme === saisie ? undefined : sqlPorteLeNom(terme),
    ...duMetier,
    deCategorie('voisin'),
    sql`(${sqlDansTexte(terme)})`,
  ]
  return { condition: sql`(${or(...niveaux)})`, rang: sqlRang(niveaux), duMetier: or(...duMetier), categories }
}
