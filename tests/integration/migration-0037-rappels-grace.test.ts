import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { VERSION_CATEGORIES } from '../../shared/admin'
import { EXPLORER_TYPES_EMAIL } from '../../shared/explorer'
import { TRANSACTIONAL_EMAIL_TYPES } from '../../shared/jobs'
import {
  CONSTAT_ABONNEMENT_EMAIL_TYPE,
  OCCURRENCE_CONSTAT_PREFIXE,
  OCCURRENCE_GRACE_PREFIXE,
  RAPPELS_CATEGORIE,
  RAPPELS_CLE_CONFIG,
  RAPPELS_DEFAUT,
  RAPPEL_GRACE_EMAIL_TYPE,
} from '../../shared/rappels-abonnement'
import { schemaValeursRappels } from '../../shared/schemas/admin-versions'
import { db } from '../../server/utils/db'
import { erreurPostgres, rejet } from './support/erreurs'

// R1 : migration 0037 (rappels de fin d'abonnement payé et de grâce) : deux types d'e-mail de service dans l'outbox
// (`abonnement_grace_rappel`, `abonnement_constat`), catégorie de configuration `rappels` (clé unique `abonnement`) et sa
// version 1 seedée. Couvre CA-R60 (chaque CHECK de l'outbox : valide accepté, invalide refusé), CA-R61 (v1 = RAPPELS_DEFAUT, clé
// autre refusée) et CA-R62 (rejeu sans erreur ni doublon, retour arrière documenté, remontée ; « No schema changes » de
// drizzle-kit est prouvé par la chaîne de snapshots ci-dessous et par `db:generate`, voir le rapport).
// État de la base APRÈS la migration (jouée par le globalSetup sur la vraie base de test), contraintes éprouvées par des écritures
// RÉELLES, puis REJEU, RETOUR ARRIÈRE documenté (bloc ROLLBACK exécuté tel quel) et remontée.
// DISCIPLINE : `configuration_versions` refuse DELETE (42501). Tout test qui ÉCRIT s'exécute dans une transaction TOUJOURS annulée
// (`dansTransactionAnnulee`) ; un refus attendu s'exécute dans un point de sauvegarde (`refus`) pour que la transaction survive.
// La base commune n'en garde aucune trace (le dernier test le vérifie).

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../server/db/migrations')
const TAG = '0037_r1_rappels_grace'
const WHEN_0037 = 1795550905752
const MARQUEUR_RUPTURE = '@@RUPTURE@@'
const CHECK_VIOLATION = '23514'
const UNIQUE_VIOLATION = '23505'
const INSUFFICIENT_PRIVILEGE = '42501'
const RAISE_EXCEPTION = 'P0001'

const ID_SEED = 'r1000000-rappels-abonnement-1'
const ID_SEED_ESSAI = 'e1000000-essai-inscription-1'
const TABLES_TOUCHEES = ['configuration_versions', 'emails_transactionnels'] as const

// Les listes de 0036 et de 0037 sont écrites ICI (et non lues dans le code) : la migration fige sa propre liste, le test
// compare ensuite la dernière à celle du code (TRANSACTIONAL_EMAIL_TYPES).
const TYPES_0036 = [
  'reservation_professionnel_nouvelle', 'reservation_visiteur_recue', 'reservation_visiteur_confirmee', 'reservation_visiteur_annulee',
  'reservation_visiteur_refusee', 'demande_professionnel_nouvelle', 'demande_visiteur_recue', 'message_professionnel_nouvelle',
  'reservation_visiteur_rappel', 'utilisateur_resume_hebdo', 'utilisateur_rappel_journee', 'abonnement_rappel', 'paiement_confirme',
  'utilisateur_suspendu', 'utilisateur_reactive', 'utilisateur_jours_offerts', 'utilisateur_depubliee',
  'abonnement_essai_services', 'abonnement_essai_statistiques', 'abonnement_essai_constat',
]
const TYPE_GRACE = 'abonnement_grace_rappel'
const TYPE_CONSTAT = 'abonnement_constat'
const TYPES_R1 = [TYPE_GRACE, TYPE_CONSTAT]
const TYPES_RELATIONNELS = ['utilisateur_resume_hebdo', 'abonnement_essai_services', 'abonnement_essai_statistiques']
const TYPES_A_OCCURRENCE_0036 = [
  'reservation_visiteur_rappel', 'utilisateur_resume_hebdo', 'utilisateur_rappel_journee', 'abonnement_rappel',
  'abonnement_essai_services', 'abonnement_essai_statistiques', 'abonnement_essai_constat',
]
const TYPES_A_OCCURRENCE = [...TYPES_A_OCCURRENCE_0036, ...TYPES_R1]

const EXPIRE_ISO = '2026-12-11T23:00:00.000Z'
const OCCURRENCE_GRACE_1 = `${OCCURRENCE_GRACE_PREFIXE}1:${EXPIRE_ISO}`
const OCCURRENCE_GRACE_4 = `${OCCURRENCE_GRACE_PREFIXE}4:${EXPIRE_ISO}`
const OCCURRENCE_GRACE_10 = `${OCCURRENCE_GRACE_PREFIXE}10:${EXPIRE_ISO}`
const OCCURRENCE_FIN = `${OCCURRENCE_CONSTAT_PREFIXE}${EXPIRE_ISO}`

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Lecteur = Pick<typeof db, 'execute'>
class AnnulationVolontaire extends Error {}

function contenu(prefixe: string): string {
  const fichiers = readdirSync(MIGRATIONS_DIR).filter((f) => f.startsWith(`${prefixe}_`) && f.endsWith('.sql'))
  if (fichiers.length !== 1) throw new Error(`Une seule migration ${prefixe}_ est attendue, reçu : ${fichiers.join(', ') || 'aucune'}.`)
  return readFileSync(path.join(MIGRATIONS_DIR, fichiers[0]!), 'utf-8')
}

/**
 * Instructions du « up » : tout ce qui précède le bloc ROLLBACK, découpé sur les marqueurs `--> statement-breakpoint` de
 * drizzle-kit (ce que fait `migrate`), commentaires de ligne retirés.
 */
function instructionsUp(prefixe = '0037'): string[] {
  const texte = contenu(prefixe)
  return texte
    .slice(0, texte.indexOf('-- ROLLBACK'))
    .replaceAll('--> statement-breakpoint', `\n${MARQUEUR_RUPTURE}\n`)
    .split('\n').filter((ligne) => !ligne.trimStart().startsWith('--')).join('\n')
    .split(MARQUEUR_RUPTURE).map((i) => i.trim().replace(/;$/, '')).filter((i) => i !== '')
}

/** Bloc ROLLBACK commenté (entre BEGIN; et COMMIT;), une instruction par ligne. */
function instructionsRollback(prefixe = '0037'): string[] {
  const lignes = contenu(prefixe).split('\n')
  const debut = lignes.findIndex((l) => l.trim() === '-- BEGIN;')
  const fin = lignes.findIndex((l) => l.trim() === '-- COMMIT;')
  if (debut === -1 || fin <= debut) throw new Error('Bloc ROLLBACK BEGIN/COMMIT introuvable.')
  return lignes.slice(debut + 1, fin).map((l) => l.replace(/^--\s?/, '').trim()).filter((l) => l !== '')
}

async function executer(tx: Tx, instructions: string[]): Promise<void> {
  for (const instruction of instructions) await tx.execute(sql.raw(instruction))
}

// 0039 (Explorer) est POSTÉRIEURE à 0037 et redéfinit les CHECK de l'outbox (25 types) : rejouer 0037 seule rendrait l'état « à la migration
// 0037 » (22 types), pas l'état COURANT que ces tests comparent à l'origine. On la rejoue donc juste après, et on la retire d'abord
// (son propre bloc ROLLBACK, ordre inverse des migrations) quand on retire 0037.
async function rejouer0039(tx: Tx): Promise<void> {
  await executer(tx, instructionsUp('0039'))
}

async function retirer0039(tx: Tx): Promise<void> {
  await executer(tx, instructionsRollback('0039'))
}

async function dansTransactionAnnulee(corps: (tx: Tx) => Promise<void>): Promise<void> {
  const erreur = await rejet(db.transaction(async (tx) => {
    await corps(tx)
    throw new AnnulationVolontaire('annulation volontaire de la transaction de test')
  }))
  expect(erreur.brute).toBeInstanceOf(AnnulationVolontaire)
}

/** Joue une écriture qui doit échouer dans un point de sauvegarde, pour que la transaction survive. */
async function refus(tx: Tx, requete: SQL | string) {
  await tx.execute(sql`SAVEPOINT avant_refus`)
  const erreur = await rejet(tx.execute(typeof requete === 'string' ? sql.raw(requete) : requete))
  await tx.execute(sql`ROLLBACK TO SAVEPOINT avant_refus`)
  return erreur
}

function messageSql(erreur: { brute: unknown, message: string }): string {
  const cause = (erreur.brute as { cause?: { message?: unknown } } | null)?.cause
  return typeof cause?.message === 'string' ? cause.message : erreur.message
}

// --- Écritures de test (SQL paramétré, jamais concaténé) ---

function insererVersion(id: string, categorie: string, cle: string, numero: number, statut = 'brouillon', valeurs: unknown = RAPPELS_DEFAUT): SQL {
  const effective = statut === 'brouillon' ? null : '2026-12-01T00:00:00Z'
  return sql`INSERT INTO configuration_versions (id, categorie, cle, numero, valeurs, statut, effective_a, motif, cree_par)
    VALUES (${id}, ${categorie}, ${cle}, ${numero}, ${JSON.stringify(valeurs)}::jsonb, ${statut}, ${effective}::timestamptz, ${'Version de test de la migration'}, ${'admin-1'})`
}

/** Catégorie liée au type (emails_transactionnels_categorie_type_check) : seuls le résumé et les deux relances d'essai sont `relationnel`. */
function categorieAttendue(type: string): string {
  return TYPES_RELATIONNELS.includes(type) ? 'relationnel' : 'transactionnel'
}

function insererEmail(id: string, type: string, occurrence: string, options: { categorie?: string, entiteType?: string, entiteId?: string } = {}): SQL {
  const entite = options.entiteType ?? type.split('_')[0]!
  return sql`INSERT INTO emails_transactionnels (id, type, entite_type, entite_id, occurrence, categorie)
    VALUES (${id}, ${type}, ${entite}, ${options.entiteId ?? `entite-${id}`}, ${occurrence}, ${options.categorie ?? categorieAttendue(type)})`
}

// --- Lectures ---

interface LigneConfiguration {
  id: string
  categorie: string
  cle: string
  numero: number
  valeurs: unknown
  statut: string
  effective_a: Date
  cree_par: string
  motif: string
}

async function versionsRappels(lecteur: Lecteur): Promise<LigneConfiguration[]> {
  const resultat = await lecteur.execute<LigneConfiguration>(sql`
    SELECT id, categorie, cle, numero, valeurs, statut, effective_a, cree_par, motif
    FROM configuration_versions WHERE categorie = ${RAPPELS_CATEGORIE} ORDER BY numero`)
  return resultat.rows
}

interface Structure {
  contraintes: Array<{ table: string, nom: string, definition: string, validee: boolean }>
  index: Array<{ nom: string, definition: string }>
  declencheurs: Array<{ nom: string, table: string, etat: string, definition: string }>
}

/** Empreinte de la structure touchée par 0037, comparable avant / après un rejeu ou un aller-retour. */
async function structure(lecteur: Lecteur): Promise<Structure> {
  const liste = sql.join(TABLES_TOUCHEES.map((t) => sql`${t}`), sql`, `)
  const contraintes = await lecteur.execute<{ table: string, nom: string, definition: string, validee: boolean }>(sql`
    SELECT conrelid::regclass::text AS table, conname AS nom, pg_get_constraintdef(oid) AS definition, convalidated AS validee
    FROM pg_constraint WHERE conrelid::regclass::text IN (${liste}) ORDER BY 1, 2`)
  const index = await lecteur.execute<{ nom: string, definition: string }>(sql`
    SELECT indexname AS nom, indexdef AS definition FROM pg_indexes
    WHERE schemaname = 'public' AND tablename IN (${liste}) ORDER BY 1`)
  const declencheurs = await lecteur.execute<{ nom: string, table: string, etat: string, definition: string }>(sql`
    SELECT tgname AS nom, tgrelid::regclass::text AS table, tgenabled::text AS etat, pg_get_triggerdef(oid) AS definition
    FROM pg_trigger WHERE NOT tgisinternal AND tgrelid::regclass::text IN (${liste}) ORDER BY 1`)
  return { contraintes: contraintes.rows, index: index.rows, declencheurs: declencheurs.rows }
}

/** Valeurs littérales `'...'` d'une définition de CHECK (liste IN / ANY), dans l'ordre. */
function litteraux(definition: string): string[] {
  return [...definition.matchAll(/'([^']*)'::text/g)].map((m) => m[1]!).filter((valeur) => valeur !== '')
}

async function definitionContrainte(lecteur: Lecteur, table: string, nom: string): Promise<string> {
  const resultat = await lecteur.execute<{ definition: string }>(sql`
    SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid = ${`public.${table}`}::regclass AND conname = ${nom}`)
  return resultat.rows[0]?.definition ?? ''
}

async function compter(lecteur: Lecteur, requete: SQL): Promise<number> {
  return (await lecteur.execute<{ n: number }>(requete)).rows[0]?.n ?? -1
}

describe('migration 0037 : fichiers et journal drizzle', () => {
  it('should exist once, with its snapshot, an idempotent up that touches no table and the commented manual rollback', () => {
    const texte = contenu('0037')
    const up = instructionsUp().join('\n')

    expect(readdirSync(MIGRATIONS_DIR)).toContain(`${TAG}.sql`)
    expect(existsSync(path.join(MIGRATIONS_DIR, 'meta/0037_snapshot.json'))).toBe(true)
    expect(texte).toMatch(/-- ROLLBACK/)
    expect(texte).toMatch(/--\s*DELETE FROM drizzle\.__drizzle_migrations/)
    expect(up).toMatch(/ON CONFLICT DO NOTHING/)
    // Idempotence : aucune création ni suppression « nue » (voir les tests de rejeu pour la preuve par l'exécution).
    expect(up).not.toMatch(/CREATE (TABLE|UNIQUE INDEX|INDEX|TRIGGER|FUNCTION)/)
    expect(up).not.toMatch(/ADD COLUMN/)
    for (const suppression of up.matchAll(/DROP CONSTRAINT ("?\w+"? )?"?\w+"?/g)) expect(suppression[0], suppression[0]).toMatch(/IF EXISTS/)
    // Toute contrainte posée est d'abord NOT VALID puis validée (pas de scan sous verrou d'écriture hors transaction).
    expect(up.match(/NOT VALID/g)?.length).toBe(4)
    expect(up.match(/VALIDATE CONSTRAINT/g)?.length).toBe(4)
    // La liaison catégorie <-> type n'est PAS redéfinie : les deux types sont `transactionnel`.
    expect(up).not.toMatch(/emails_transactionnels_categorie_type_check/)
    // Aucune concaténation dynamique : pas d'EXECUTE.
    expect(up).not.toMatch(/\bEXECUTE\b '/)
  })

  it('should be registered right after 0036 in the journal with a later date (or it would never be applied)', () => {
    const { entries } = JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf-8')) as {
      entries: Array<{ idx: number, tag: string, when: number, breakpoints: boolean }>
    }

    expect(entries.map((e) => e.idx)).toEqual(entries.map((_, i) => i))
    expect(entries[36]).toMatchObject({ idx: 36, tag: '0036_e1_essai_gratuit' })
    expect(entries[37]).toMatchObject({ idx: 37, tag: TAG, when: WHEN_0037, breakpoints: true })
    for (const entree of entries) expect(existsSync(path.join(MIGRATIONS_DIR, `${entree.tag}.sql`)), entree.tag).toBe(true)
    for (let i = 1; i < entries.length; i += 1) expect(entries[i]!.when, entries[i]!.tag).toBeGreaterThan(entries[i - 1]!.when)
  })

  it('should chain its snapshot to the one of 0036 and describe exactly the three CHECK changes (same tables, no other change)', () => {
    interface Snapshot { id: string, prevId: string, tables: Record<string, { checkConstraints: Record<string, { value: string }>, columns: unknown, indexes: unknown }> }
    const lire = (nom: string) => JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, `meta/${nom}`), 'utf-8')) as Snapshot
    const precedent = lire('0036_snapshot.json')
    const courant = lire('0037_snapshot.json')
    const checks = (s: Snapshot, table: string) => s.tables[`public.${table}`]!.checkConstraints

    expect(courant.prevId).toBe(precedent.id)
    expect(Object.keys(courant.tables).sort()).toEqual(Object.keys(precedent.tables).sort())
    for (const nom of Object.keys(courant.tables)) {
      expect(courant.tables[nom]!.columns, nom).toEqual(precedent.tables[nom]!.columns)
      expect(courant.tables[nom]!.indexes, nom).toEqual(precedent.tables[nom]!.indexes)
    }
    const changees = Object.keys(courant.tables).flatMap((nom) => Object.keys(courant.tables[nom]!.checkConstraints)
      .filter((c) => JSON.stringify(courant.tables[nom]!.checkConstraints[c]) !== JSON.stringify(precedent.tables[nom]!.checkConstraints[c]))
      .map((c) => `${nom.replace('public.', '')}.${c}`))
    expect(changees.sort()).toEqual([
      'configuration_versions.configuration_versions_categorie_check',
      'configuration_versions.configuration_versions_rappels_cle_check',
      'emails_transactionnels.emails_transactionnels_occurrence_requise_check',
      'emails_transactionnels.emails_transactionnels_type_check',
    ])
    expect(checks(courant, 'configuration_versions').configuration_versions_rappels_cle_check?.value).toContain(`'${RAPPELS_CLE_CONFIG}'`)
    // Le snapshot (texte du schéma Drizzle, sans `::text`) liste les 22 types, dans l'ordre de la migration.
    const typesDuSnapshot = [...checks(courant, 'emails_transactionnels').emails_transactionnels_type_check!.value.matchAll(/'([^']+)'/g)].map((m) => m[1])
    expect(typesDuSnapshot).toEqual([...TYPES_0036, ...TYPES_R1])
  })

  it('should have been applied by drizzle (journal row present in the database)', async () => {
    expect(await compter(db, sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${WHEN_0037}`)).toBe(1)
  })
})

describe('migration 0037 : structure en base', () => {
  it('should hold every constraint of the two tables VALIDATED, the new ones included, and add no index nor trigger', async () => {
    const etat = await structure(db)
    const noms = etat.contraintes.map((c) => `${c.table}.${c.nom}`)

    expect(etat.contraintes.filter((c) => !c.validee).map((c) => `${c.table}.${c.nom}`)).toEqual([])
    expect(noms).toEqual(expect.arrayContaining([
      'configuration_versions.configuration_versions_categorie_check',
      'configuration_versions.configuration_versions_essai_cle_check',
      'configuration_versions.configuration_versions_rappels_cle_check',
      'emails_transactionnels.emails_transactionnels_type_check',
      'emails_transactionnels.emails_transactionnels_occurrence_requise_check',
      'emails_transactionnels.emails_transactionnels_categorie_type_check',
      'emails_transactionnels.emails_transactionnels_entite_coherence_check',
    ]))
    // Aucun index ajouté : l'unicité à 4 colonnes porte l'idempotence, `abonnements_expire_le_idx` (0021) sert le balayage.
    expect(etat.index.map((i) => i.nom).sort()).toEqual([
      'configuration_versions_active_unique', 'configuration_versions_numero_unique', 'configuration_versions_pkey',
      'configuration_versions_programmee_unique', 'emails_transactionnels_entite_evenement_unique', 'emails_transactionnels_pending_idx',
      'emails_transactionnels_pkey', 'emails_transactionnels_relationnel_idx', 'emails_transactionnels_terminal_idx',
    ].sort())
    expect((await db.execute<{ nom: string }>(sql`SELECT indexname AS nom FROM pg_indexes WHERE indexname = 'abonnements_expire_le_idx'`)).rows).toHaveLength(1)
  })
})

describe('migration 0037 : outbox (CA-R60, chaque CHECK)', () => {
  it('should hold in emails_transactionnels_type_check EXACTLY the types of the code (TRANSACTIONAL_EMAIL_TYPES): the 20 of 0036 plus the 2 of R1 (22)', async () => {
    const definition = await definitionContrainte(db, 'emails_transactionnels', 'emails_transactionnels_type_check')

    expect(litteraux(definition).sort()).toEqual([...TRANSACTIONAL_EMAIL_TYPES].sort())
    // L'état courant (après la migration 0039 d'Explorer) = les 22 types de 0037 + les 3 d'Explorer.
    expect(litteraux(definition).sort()).toEqual([...TYPES_0036, ...TYPES_R1, ...EXPLORER_TYPES_EMAIL].sort())
    expect(TRANSACTIONAL_EMAIL_TYPES).toHaveLength(25)
    expect(RAPPEL_GRACE_EMAIL_TYPE).toBe(TYPE_GRACE)
    expect(CONSTAT_ABONNEMENT_EMAIL_TYPE).toBe(TYPE_CONSTAT)
  })

  it('should hold in emails_transactionnels_occurrence_requise_check the seven older types and the two new ones', async () => {
    const definition = await definitionContrainte(db, 'emails_transactionnels', 'emails_transactionnels_occurrence_requise_check')

    // + les 3 types d'Explorer (migration 0039) : leur occurrence est obligatoire aussi.
    expect(litteraux(definition).sort()).toEqual([...TYPES_A_OCCURRENCE, ...EXPLORER_TYPES_EMAIL].sort())
  })

  it('should leave emails_transactionnels_categorie_type_check UNCHANGED: `relationnel` stays reserved to the summary and the two essai reminders, the new types are `transactionnel`', async () => {
    const definition = await definitionContrainte(db, 'emails_transactionnels', 'emails_transactionnels_categorie_type_check')

    expect(litteraux(definition).filter((valeur) => valeur !== 'relationnel').sort()).toEqual([...TYPES_RELATIONNELS].sort())
    for (const type of TYPES_R1) expect(litteraux(definition), type).not.toContain(type)
  })

  it('should accept both new types for the entity `abonnement` as `transactionnel`, with occurrences G{n}:<ISO> and FIN:<ISO> within the 32 characters', async () => {
    expect([OCCURRENCE_GRACE_1.length, OCCURRENCE_GRACE_10.length, OCCURRENCE_FIN.length]).toEqual([27, 28, 28])
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(insererEmail('m-g1', TYPE_GRACE, OCCURRENCE_GRACE_1))
      await tx.execute(insererEmail('m-g4', TYPE_GRACE, OCCURRENCE_GRACE_4))
      await tx.execute(insererEmail('m-g10', TYPE_GRACE, OCCURRENCE_GRACE_10))
      await tx.execute(insererEmail('m-fin', TYPE_CONSTAT, OCCURRENCE_FIN))

      const rows = await tx.execute<{ type: string, entite_type: string, occurrence: string, categorie: string, statut: string }>(
        sql`SELECT type, entite_type, occurrence, categorie, statut FROM emails_transactionnels ORDER BY id`)
      expect(rows.rows).toEqual([
        { type: TYPE_CONSTAT, entite_type: 'abonnement', occurrence: OCCURRENCE_FIN, categorie: 'transactionnel', statut: 'en_attente' },
        { type: TYPE_GRACE, entite_type: 'abonnement', occurrence: OCCURRENCE_GRACE_1, categorie: 'transactionnel', statut: 'en_attente' },
        { type: TYPE_GRACE, entite_type: 'abonnement', occurrence: OCCURRENCE_GRACE_10, categorie: 'transactionnel', statut: 'en_attente' },
        { type: TYPE_GRACE, entite_type: 'abonnement', occurrence: OCCURRENCE_GRACE_4, categorie: 'transactionnel', statut: 'en_attente' },
      ])
    })
  })

  it('should refuse the category `relationnel` for the two new types (emails_transactionnels_categorie_type_check)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      for (const [type, occurrence] of [[TYPE_GRACE, OCCURRENCE_GRACE_1], [TYPE_CONSTAT, OCCURRENCE_FIN]] as const) {
        const erreur = await refus(tx, insererEmail(`rel-${type}`, type, occurrence, { categorie: 'relationnel' }))

        expect(erreurPostgres(erreur.brute), type).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_categorie_type_check' })
      }
    })
  })

  it('should REQUIRE an occurrence for the two new types (a replannable e-mail without key would not be idempotent)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      for (const type of TYPES_R1) {
        const erreur = await refus(tx, insererEmail(`sans-occurrence-${type}`, type, ''))

        expect(erreurPostgres(erreur.brute), type).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_occurrence_requise_check' })
      }
    })
  })

  it('should refuse the new types attached to any other entity than `abonnement` (emails_transactionnels_entite_coherence_check already admits `abonnement_%`)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      for (const type of TYPES_R1) {
        const occurrence = type === TYPE_GRACE ? OCCURRENCE_GRACE_1 : OCCURRENCE_FIN
        for (const entiteType of ['reservation', 'demande', 'message', 'utilisateur', 'paiement']) {
          const erreur = await refus(tx, insererEmail(`ent-${type}-${entiteType}`, type, occurrence, { entiteType }))

          expect(erreurPostgres(erreur.brute), `${type} / ${entiteType}`).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_entite_coherence_check' })
        }
        await tx.execute(insererEmail(`ent-${type}-ok`, type, occurrence, { entiteType: 'abonnement' }))
      }
    })
  })

  it('should refuse an unknown type close to the new ones, and an occurrence out of format (lowercase) or too long (33 characters)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const inconnu = await refus(tx, insererEmail('m-inconnu', 'abonnement_grace_autre', OCCURRENCE_GRACE_1))
      const pluriel = await refus(tx, insererEmail('m-pluriel', 'abonnement_constats', OCCURRENCE_FIN))
      const minuscules = await refus(tx, insererEmail('m-format', TYPE_GRACE, `g1:${EXPIRE_ISO}`))
      const longue = await refus(tx, insererEmail('m-long', TYPE_CONSTAT, `${OCCURRENCE_CONSTAT_PREFIXE}${'1'.repeat(29)}`))
      const espace = await refus(tx, insererEmail('m-espace', TYPE_GRACE, `G1: ${EXPIRE_ISO}`))

      expect(erreurPostgres(inconnu.brute)).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_type_check' })
      expect(erreurPostgres(pluriel.brute)).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_type_check' })
      expect(erreurPostgres(minuscules.brute)).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_occurrence_check' })
      expect(erreurPostgres(longue.brute)).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_occurrence_check' })
      expect(erreurPostgres(espace.brute)).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'emails_transactionnels_occurrence_check' })
    })
  })

  it('should deduplicate a re-scheduling (unique entity + type + occurrence) but allow a new occurrence, the other type, and ANOTHER abonnement (isolation between two accounts)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const ligne = (id: string, type: string, entiteId: string, occurrence: string) => sql`INSERT INTO emails_transactionnels (id, type, entite_type, entite_id, occurrence)
        VALUES (${id}, ${type}, 'abonnement', ${entiteId}, ${occurrence}) ON CONFLICT DO NOTHING RETURNING id`

      const premier = await tx.execute(ligne('m1', TYPE_GRACE, 'abo-A', OCCURRENCE_GRACE_1))
      const rejeu = await tx.execute(ligne('m2', TYPE_GRACE, 'abo-A', OCCURRENCE_GRACE_1))
      const autrePalier = await tx.execute(ligne('m3', TYPE_GRACE, 'abo-A', OCCURRENCE_GRACE_4))
      const constat = await tx.execute(ligne('m4', TYPE_CONSTAT, 'abo-A', OCCURRENCE_FIN))
      const constatRejeu = await tx.execute(ligne('m5', TYPE_CONSTAT, 'abo-A', OCCURRENCE_FIN))
      const autreCompte = await tx.execute(ligne('m6', TYPE_GRACE, 'abo-B', OCCURRENCE_GRACE_1))
      const nouvelleEcheance = await tx.execute(ligne('m7', TYPE_GRACE, 'abo-A', `${OCCURRENCE_GRACE_PREFIXE}1:2027-01-11T23:00:00.000Z`))

      expect([premier, rejeu, autrePalier, constat, constatRejeu, autreCompte, nouvelleEcheance].map((r) => r.rows.length)).toEqual([1, 0, 1, 1, 0, 1, 1])
      // Sans ON CONFLICT, le doublon est refusé par l'index unique.
      const doublon = await refus(tx, insererEmail('m8', TYPE_GRACE, OCCURRENCE_GRACE_1, { entiteId: 'abo-A' }))
      expect(erreurPostgres(doublon.brute)).toMatchObject({ sqlstate: UNIQUE_VIOLATION, contrainte: 'emails_transactionnels_entite_evenement_unique' })
      // Lecture scopée par abonnement : chaque compte ne voit que ses lignes.
      const duCompteB = await tx.execute<{ id: string }>(sql`SELECT id FROM emails_transactionnels WHERE entite_type = 'abonnement' AND entite_id = 'abo-B'`)
      expect(duCompteB.rows.map((r) => r.id)).toEqual(['m6'])
    })
  })

  it('should still accept every one of the 20 older types (full list copied, nothing dropped by the new CHECK)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      for (const [i, type] of TYPES_0036.entries()) {
        await tx.execute(insererEmail(`ancien-${i}`, type, TYPES_A_OCCURRENCE.includes(type) ? '2026-12-07' : ''))
      }

      expect(await compter(tx, sql`SELECT count(*)::int AS n FROM emails_transactionnels`)).toBe(20)
    })
  })
})

describe('migration 0037 : configuration_versions, catégorie `rappels` (CA-R61)', () => {
  it('should seed version 1: active, authored by `systeme`, equal to RAPPELS_DEFAUT and accepted by the strict schema of the administration', async () => {
    const rows = await versionsRappels(db)

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: ID_SEED, categorie: 'rappels', cle: RAPPELS_CLE_CONFIG, numero: 1, statut: 'active', cree_par: 'systeme' })
    expect(rows[0]?.valeurs).toEqual(RAPPELS_DEFAUT)
    expect(rows[0]?.valeurs).toEqual({ avantEcheanceJours: [7, 3, 0], graceApresJours: [1, 4] })
    expect(schemaValeursRappels.safeParse(rows[0]?.valeurs).success).toBe(true)
    expect(new Date(rows[0]!.effective_a).toISOString()).toBe('2000-01-01T00:00:00.000Z')
    expect(rows[0]!.motif.trim().length).toBeGreaterThanOrEqual(5)
    expect(rows[0]!.motif.trim().length).toBeLessThanOrEqual(500)
    expect(rows[0]!.motif).toBe('Calendrier initial des rappels d\'abonnement (0037)')
  })

  it('should accept the category `rappels` with the key `abonnement`, and every older category (essai v1 untouched)', async () => {
    expect([...VERSION_CATEGORIES]).toEqual(['plan', 'prix', 'frais', 'moyens', 'essai', 'rappels'])
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(insererVersion('r1000000-rappels-abonnement-2', 'rappels', 'abonnement', 2))
      await tx.execute(insererVersion('r1000000-essai-test-essai', 'essai', 'inscription', 9))
      await tx.execute(insererVersion('r1000000-essai-test-plan', 'plan', 'gratuit', 9))
      await tx.execute(insererVersion('r1000000-essai-test-prix', 'prix', 'payant', 9))
      await tx.execute(insererVersion('r1000000-essai-test-frais', 'frais', 'kpay:mobile_money', 9))
      await tx.execute(insererVersion('r1000000-essai-test-moyens', 'moyens', 'kpay', 9))

      expect((await versionsRappels(tx)).map((r) => [r.id, r.statut])).toEqual([[ID_SEED, 'active'], ['r1000000-rappels-abonnement-2', 'brouillon']])
      expect(await compter(tx, sql`SELECT count(*)::int AS n FROM configuration_versions WHERE id = ${ID_SEED_ESSAI} AND statut = 'active'`)).toBe(1)
    })
  })

  it('should refuse the category `rappels` with any other key (configuration_versions_rappels_cle_check), and `abonnement` under another category keeps its own rules', async () => {
    await dansTransactionAnnulee(async (tx) => {
      for (const cle of ['autre', 'abonnements', 'abonnement2', 'inscription', 'kpay']) {
        const erreur = await refus(tx, insererVersion('r1000000-rappels-refus', 'rappels', cle, 2))

        expect(erreurPostgres(erreur.brute), `cle ${cle}`).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'configuration_versions_rappels_cle_check' })
      }
      const essai = await refus(tx, insererVersion('r1000000-essai-refus', 'essai', RAPPELS_CLE_CONFIG, 2))
      const plan = await refus(tx, insererVersion('r1000000-plan-refus', 'plan', RAPPELS_CLE_CONFIG, 2))

      expect(erreurPostgres(essai.brute)).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'configuration_versions_essai_cle_check' })
      expect(erreurPostgres(plan.brute)).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'configuration_versions_plan_cle_check' })
    })
  })

  it('should refuse `Rappels` and any unknown category (configuration_versions_categorie_check)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      for (const categorie of ['Rappels', 'RAPPELS', 'rappel', 'rappels ', 'relances']) {
        const erreur = await refus(tx, insererVersion('r1000000-categorie-refus', categorie, RAPPELS_CLE_CONFIG, 2))

        expect(erreurPostgres(erreur.brute), `categorie ${JSON.stringify(categorie)}`).toMatchObject({ sqlstate: CHECK_VIOLATION, contrainte: 'configuration_versions_categorie_check' })
      }
    })
  })

  it('should keep ONE active version per key (unique partial index) and the protection trigger on the seeded version (content frozen, no DELETE: 42501)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const doublon = await refus(tx, insererVersion('r1000000-rappels-abonnement-9', 'rappels', 'abonnement', 3, 'active'))
      const modif = await refus(tx, sql`UPDATE configuration_versions SET valeurs = '{"avantEcheanceJours":[1],"graceApresJours":[]}'::jsonb WHERE id = ${ID_SEED}`)
      const suppr = await refus(tx, sql`DELETE FROM configuration_versions WHERE id = ${ID_SEED}`)

      expect(erreurPostgres(doublon.brute)).toMatchObject({ sqlstate: UNIQUE_VIOLATION, contrainte: 'configuration_versions_active_unique' })
      expect(erreurPostgres(modif.brute).sqlstate).toBe(INSUFFICIENT_PRIVILEGE)
      expect(erreurPostgres(suppr.brute).sqlstate).toBe(INSUFFICIENT_PRIVILEGE)
    })
  })
})

describe('migration 0037 : rejeu, retour arrière documenté, remontée (CA-R62)', () => {
  it('should replay twice without error and leave the structure and the seed exactly as they were (no duplicate)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const structureAvant = await structure(tx)
      const versionsAvant = await versionsRappels(tx)

      await executer(tx, instructionsUp())
      await executer(tx, instructionsUp())
      await rejouer0039(tx)

      expect(await structure(tx)).toEqual(structureAvant)
      expect(await versionsRappels(tx)).toEqual(versionsAvant)
      expect(versionsAvant).toHaveLength(1)
      expect(await compter(tx, sql`SELECT count(*)::int AS n FROM configuration_versions WHERE categorie = ${RAPPELS_CATEGORIE}`)).toBe(1)
    })
  })

  it('should replay without touching what the administration did (v1 replaced by an administration v2) nor the outbox (queued R1 e-mails kept)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(insererEmail('m-g1', TYPE_GRACE, OCCURRENCE_GRACE_1))
      await tx.execute(insererEmail('m-fin', TYPE_CONSTAT, OCCURRENCE_FIN))
      await tx.execute(sql`UPDATE configuration_versions SET statut = 'remplacee' WHERE id = ${ID_SEED}`)
      await tx.execute(insererVersion('a9000000-rappels-abonnement-2', 'rappels', 'abonnement', 2, 'active', { avantEcheanceJours: [10, 3, 0], graceApresJours: [2] }))
      const avant = await versionsRappels(tx)

      await executer(tx, instructionsUp())

      expect(await versionsRappels(tx)).toEqual(avant)
      expect(avant.map((r) => `${r.id}:${r.statut}`)).toEqual([`${ID_SEED}:remplacee`, 'a9000000-rappels-abonnement-2:active'])
      expect((await tx.execute<{ id: string }>(sql`SELECT id FROM emails_transactionnels ORDER BY id`)).rows.map((r) => r.id)).toEqual(['m-fin', 'm-g1'])
    })
  })

  it('should also replay on a database where the CHECK constraints are missing (partial earlier run) and where an R1 e-mail already sits in the outbox', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(insererEmail('m-g1', TYPE_GRACE, OCCURRENCE_GRACE_1))
      const attendu = await structure(tx)
      await tx.execute(sql`ALTER TABLE emails_transactionnels DROP CONSTRAINT emails_transactionnels_type_check`)
      await tx.execute(sql`ALTER TABLE configuration_versions DROP CONSTRAINT configuration_versions_rappels_cle_check`)

      await executer(tx, instructionsUp())
      await rejouer0039(tx)

      expect(await structure(tx)).toEqual(attendu)
    })
  })

  it('should REFUSE a replay of 0036 on top of 0037 (its old category list would orphan the `rappels` version: VALIDATE fails, nothing changes), and come back identical once 0037 is rolled back first', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const origine = await structure(tx)

      await tx.execute(sql`SAVEPOINT avant_rejeu_0036`)
      const erreur = await rejet(executer(tx, instructionsUp('0036')))
      await tx.execute(sql`ROLLBACK TO SAVEPOINT avant_rejeu_0036`)

      expect(erreurPostgres(erreur.brute).sqlstate).toBe(CHECK_VIOLATION)
      expect(messageSql(erreur)).toContain('configuration_versions_categorie_check')
      expect(await structure(tx)).toEqual(origine)

      // Ordre supporté : 0037 retirée (bloc ROLLBACK), puis 0036 rejouée, puis 0037 remontée.
      await retirer0039(tx)
      await executer(tx, instructionsRollback())
      await executer(tx, instructionsUp('0036'))
      expect(litteraux(await definitionContrainte(tx, 'emails_transactionnels', 'emails_transactionnels_type_check')).sort()).toEqual([...TYPES_0036].sort())
      const refuse = await refus(tx, insererEmail('m-g1', TYPE_GRACE, OCCURRENCE_GRACE_1))
      expect(erreurPostgres(refuse.brute).contrainte).toBe('emails_transactionnels_type_check')
      await executer(tx, instructionsUp())
      await rejouer0039(tx)

      expect(await structure(tx)).toEqual(origine)
    })
  })

  it('should roll back (documented block, executed as is): R1 rows and v1 gone, 0036 lists restored, 0036 untouched, journal row removed; then come back up identical', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const structureOrigine = await structure(tx)
      const versionsOrigine = await versionsRappels(tx)
      await tx.execute(insererEmail('mail-g1', TYPE_GRACE, OCCURRENCE_GRACE_1))
      await tx.execute(insererEmail('mail-fin', TYPE_CONSTAT, OCCURRENCE_FIN))
      await tx.execute(insererEmail('mail-rappel', 'abonnement_rappel', `J7:${EXPIRE_ISO}`))
      await tx.execute(insererEmail('mail-essai', 'abonnement_essai_constat', '2026-12-07'))

      await retirer0039(tx)
      await executer(tx, instructionsRollback())

      expect(await versionsRappels(tx)).toEqual([])
      expect((await tx.execute<{ id: string }>(sql`SELECT id FROM emails_transactionnels ORDER BY id`)).rows.map((r) => r.id)).toEqual(['mail-essai', 'mail-rappel'])
      expect(await compter(tx, sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${WHEN_0037}`)).toBe(0)
      expect((await tx.execute<{ etat: string }>(sql`SELECT tgenabled::text AS etat FROM pg_trigger WHERE tgname = 'configuration_versions_proteger'`)).rows[0]?.etat).toBe('O')
      // Listes de 0036 rétablies, VALIDÉES ; ce qui appartient à 0036 est intact (v1 `essai`, clé de l'essai).
      expect(litteraux(await definitionContrainte(tx, 'emails_transactionnels', 'emails_transactionnels_type_check')).sort()).toEqual([...TYPES_0036].sort())
      expect(litteraux(await definitionContrainte(tx, 'emails_transactionnels', 'emails_transactionnels_occurrence_requise_check')).sort())
        .toEqual([...TYPES_A_OCCURRENCE_0036].sort())
      expect(litteraux(await definitionContrainte(tx, 'configuration_versions', 'configuration_versions_categorie_check')))
        .toEqual(['plan', 'prix', 'frais', 'moyens', 'essai'])
      expect(await definitionContrainte(tx, 'configuration_versions', 'configuration_versions_rappels_cle_check')).toBe('')
      expect(await definitionContrainte(tx, 'configuration_versions', 'configuration_versions_essai_cle_check')).not.toBe('')
      expect((await structure(tx)).contraintes.filter((c) => !c.validee)).toEqual([])
      expect(await compter(tx, sql`SELECT count(*)::int AS n FROM configuration_versions WHERE id = ${ID_SEED_ESSAI} AND statut = 'active'`)).toBe(1)

      // L'état d'avant 0037 refuse bien ce que 0037 permet.
      const type = await refus(tx, insererEmail('mail-2', TYPE_GRACE, OCCURRENCE_GRACE_1))
      const constat = await refus(tx, insererEmail('mail-3', TYPE_CONSTAT, OCCURRENCE_FIN))
      const categorie = await refus(tx, insererVersion('r1000000-rappels-abonnement-2', 'rappels', 'abonnement', 2))
      expect(erreurPostgres(type.brute).contrainte).toBe('emails_transactionnels_type_check')
      expect(erreurPostgres(constat.brute).contrainte).toBe('emails_transactionnels_type_check')
      expect(erreurPostgres(categorie.brute).contrainte).toBe('configuration_versions_categorie_check')

      await executer(tx, instructionsUp())
      await rejouer0039(tx)

      expect(await structure(tx)).toEqual(structureOrigine)
      expect(await versionsRappels(tx)).toEqual(versionsOrigine)
      // Et le déclencheur de protection fonctionne toujours sur la v1 remontée.
      expect(erreurPostgres((await refus(tx, sql`DELETE FROM configuration_versions WHERE id = ${ID_SEED}`)).brute).sqlstate).toBe(INSUFFICIENT_PRIVILEGE)
    })
  })

  it('should let its rollback guard pass on the migrated state, and REFUSE it (P0001, data kept) when the administration created or replaced a `rappels` version', async () => {
    const garde = instructionsRollback().find((i) => i.startsWith('DO $$'))!

    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(sql.raw(garde)) // état d'origine (v1 seule, active, `systeme`) : le garde-fou laisse passer
    })
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(insererVersion('a9000000-rappels-abonnement-2', 'rappels', 'abonnement', 2))

      const erreur = await refus(tx, garde)

      expect(erreurPostgres(erreur.brute).sqlstate).toBe(RAISE_EXCEPTION)
      expect(messageSql(erreur)).toContain('rollback 0037 refuse')
      expect(await compter(tx, sql`SELECT count(*)::int AS n FROM configuration_versions WHERE categorie = 'rappels'`)).toBe(2)
    })
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(sql`UPDATE configuration_versions SET statut = 'remplacee' WHERE id = ${ID_SEED}`)

      expect(erreurPostgres((await refus(tx, garde)).brute).sqlstate).toBe(RAISE_EXCEPTION)
    })
  })

  it('should leave the common database as migrated (seed active, constraints validated, journal row, no R1 outbox row): nothing committed by the tests above', async () => {
    const etat = await structure(db)

    expect((await versionsRappels(db)).map((r) => `${r.id}:${r.statut}`)).toEqual([`${ID_SEED}:active`])
    expect(etat.contraintes.filter((c) => !c.validee)).toEqual([])
    expect(litteraux(await definitionContrainte(db, 'emails_transactionnels', 'emails_transactionnels_type_check')).sort()).toEqual([...TRANSACTIONAL_EMAIL_TYPES].sort())
    expect(await compter(db, sql`SELECT count(*)::int AS n FROM emails_transactionnels WHERE type IN (${TYPE_GRACE}, ${TYPE_CONSTAT})`)).toBe(0)
    expect(await compter(db, sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${WHEN_0037}`)).toBe(1)
  })
})
