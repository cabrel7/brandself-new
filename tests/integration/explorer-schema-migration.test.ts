import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { EXPLORER_TYPES_EMAIL } from '../../shared/explorer'
import { db } from '../../server/utils/db'
import { rejet } from './support/erreurs'

// Explorer v1, migration 0039 : REJEU, RETOUR ARRIÈRE documenté (bloc ROLLBACK exécuté tel quel) puis REMONTÉE, garde-fou du retour
// arrière et pré-contrôle du username `explorer`. Tout s'exécute dans une transaction TOUJOURS annulée (le DDL de PostgreSQL est
// transactionnel) : la base de test n'en garde aucune trace, le dernier test le vérifie. Les contraintes elles-mêmes sont éprouvées
// dans explorer-schema-contraintes.test.ts.

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../server/db/migrations')
const MARQUEUR_RUPTURE = '@@RUPTURE@@'
const RAISE_EXCEPTION = 'P0001'
const TABLES_EXPLORER = ['explorer_categories', 'explorer_synonymes', 'explorer_villes', 'explorer_villes_variantes'] as const
const TABLES_TOUCHEES = ['vitrines', 'pays', 'vues', 'statistiques_jour_sources', 'emails_transactionnels', ...TABLES_EXPLORER] as const
const COLONNES_VITRINES = [
  'explorer_ouvert_le', 'explorer_choisi_le', 'explorer_prevenu_le', 'explorer_exclu_le', 'explorer_exclusion_motif',
  'explorer_metier_id', 'explorer_ville_id', 'explorer_texte',
]
const TYPES_0037 = [
  'reservation_professionnel_nouvelle', 'reservation_visiteur_recue', 'reservation_visiteur_confirmee', 'reservation_visiteur_annulee',
  'reservation_visiteur_refusee', 'demande_professionnel_nouvelle', 'demande_visiteur_recue', 'message_professionnel_nouvelle',
  'reservation_visiteur_rappel', 'utilisateur_resume_hebdo', 'utilisateur_rappel_journee', 'abonnement_rappel', 'paiement_confirme',
  'utilisateur_suspendu', 'utilisateur_reactive', 'utilisateur_jours_offerts', 'utilisateur_depubliee',
  'abonnement_essai_services', 'abonnement_essai_statistiques', 'abonnement_essai_constat', 'abonnement_grace_rappel', 'abonnement_constat',
]

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Lecteur = Pick<typeof db, 'execute'>
class AnnulationVolontaire extends Error {}

function contenu(): string {
  const fichiers = readdirSync(MIGRATIONS_DIR).filter((f) => f.startsWith('0039_') && f.endsWith('.sql'))
  if (fichiers.length !== 1) throw new Error(`Une seule migration 0039_ est attendue, reçu : ${fichiers.join(', ') || 'aucune'}.`)
  return readFileSync(path.join(MIGRATIONS_DIR, fichiers[0]!), 'utf-8')
}

/** Instructions du « up » telles que drizzle-kit migrate les découpe (marqueurs), commentaires de ligne retirés. */
function instructionsUp(texte = contenu()): string[] {
  return texte
    .slice(0, texte.indexOf('-- ROLLBACK'))
    .replaceAll('--> statement-breakpoint', `\n${MARQUEUR_RUPTURE}\n`)
    .split('\n').filter((ligne) => !ligne.trimStart().startsWith('--')).join('\n')
    .split(MARQUEUR_RUPTURE).map((i) => i.trim().replace(/;$/, '')).filter((i) => i !== '')
}

/** Bloc ROLLBACK commenté (entre BEGIN; et COMMIT;), une instruction par ligne. */
function instructionsRollback(texte = contenu()): string[] {
  const lignes = texte.split('\n')
  const debut = lignes.findIndex((l) => l.trim() === '-- BEGIN;')
  const fin = lignes.findIndex((l) => l.trim() === '-- COMMIT;')
  if (debut === -1 || fin <= debut) throw new Error('Bloc ROLLBACK BEGIN/COMMIT introuvable.')
  return lignes.slice(debut + 1, fin).map((l) => l.replace(/^--\s?/, '').trim()).filter((l) => l !== '')
}

/** Texte d'une migration POSTÉRIEURE à 0039 (0040, 0041), retirée avant elle et rejouée après elle. */
function contenuDe(numero: string): string {
  const fichiers = readdirSync(MIGRATIONS_DIR).filter((f) => f.startsWith(`${numero}_`) && f.endsWith('.sql'))
  if (fichiers.length !== 1) throw new Error(`Une seule migration ${numero}_ est attendue, reçu : ${fichiers.join(', ') || 'aucune'}.`)
  return readFileSync(path.join(MIGRATIONS_DIR, fichiers[0]!), 'utf-8')
}

/** Retour arrière des migrations postérieures, de la plus récente à la plus ancienne (0040 retire `explorer_avis_vu_le`, 0041 la France). */
function instructionsRollbackPosterieures(): string[] {
  return ['0041', '0040'].flatMap((numero) => instructionsRollback(contenuDe(numero)))
}

/** Remontée des migrations postérieures, dans l'ordre. */
function instructionsUpPosterieures(): string[] {
  return ['0040', '0041'].flatMap((numero) => instructionsUp(contenuDe(numero)))
}

function whenDuJournal(): number {
  const { entries } = JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf-8')) as { entries: Array<{ idx: number, when: number }> }
  return entries.find((e) => e.idx === 39)!.when
}

async function executer(tx: Tx, instructions: string[]): Promise<void> {
  for (const instruction of instructions) await tx.execute(sql.raw(instruction))
}

async function dansTransactionAnnulee(corps: (tx: Tx) => Promise<void>): Promise<void> {
  const erreur = await rejet(db.transaction(async (tx) => {
    await corps(tx)
    throw new AnnulationVolontaire('annulation volontaire de la transaction de test')
  }))
  // Une assertion ou une écriture en échec DANS la transaction doit remonter telle quelle (jamais masquée par l'annulation).
  if (!(erreur.brute instanceof AnnulationVolontaire)) throw erreur.brute
}

function messageSql(erreur: { brute: unknown, message: string }): string {
  const cause = (erreur.brute as { cause?: { message?: unknown } } | null)?.cause
  return typeof cause?.message === 'string' ? cause.message : erreur.message
}

function codeSql(erreur: { brute: unknown }): string | undefined {
  const code = ((erreur.brute as { cause?: { code?: unknown } } | null)?.cause)?.code
  return typeof code === 'string' ? code : undefined
}

/** Joue une instruction qui doit échouer dans un point de sauvegarde, pour que la transaction survive. */
async function refus(tx: Tx, requete: SQL | string) {
  await tx.execute(sql`SAVEPOINT avant_refus`)
  const erreur = await rejet(tx.execute(typeof requete === 'string' ? sql.raw(requete) : requete))
  await tx.execute(sql`ROLLBACK TO SAVEPOINT avant_refus`)
  return { code: codeSql(erreur), message: messageSql(erreur) }
}

async function creerVitrine(tx: Tx, id: string, username = `v-${id}`): Promise<void> {
  await tx.execute(sql`INSERT INTO users (id, name, email) VALUES (${`u-${id}`}, ${`Compte ${id}`}, ${`${id}@exemple.test`})`)
  await tx.execute(sql`INSERT INTO vitrines (id, user_id, username, prenom, nom, metier, ville, pays)
    VALUES (${id}, ${`u-${id}`}, ${username}, 'Awa', 'Test', 'Cardiologue', 'Douala', 'CM')`)
}

// --- Lectures ---

interface Structure {
  colonnes: Array<Record<string, unknown>>
  contraintes: Array<{ table: string, nom: string, definition: string, validee: boolean }>
  index: Array<{ table: string, nom: string, definition: string }>
  declencheurs: Array<{ nom: string, table: string, etat: string, definition: string }>
  fonctions: Array<{ nom: string, definition: string, volatilite: string }>
}

/** Empreinte de la structure touchée par 0039 (tables absentes = lignes absentes), comparable avant / après un aller-retour. */
async function structure(lecteur: Lecteur): Promise<Structure> {
  const liste = sql.join(TABLES_TOUCHEES.map((t) => sql`${t}`), sql`, `)
  const colonnes = await lecteur.execute<Record<string, unknown>>(sql`
    SELECT table_name, column_name, data_type, is_nullable, column_default, is_generated, generation_expression
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN (${liste}) ORDER BY table_name, column_name`)
  const contraintes = await lecteur.execute<{ table: string, nom: string, definition: string, validee: boolean }>(sql`
    SELECT c.relname AS table, con.conname AS nom, pg_get_constraintdef(con.oid) AS definition, con.convalidated AS validee
    FROM pg_constraint con JOIN pg_class c ON c.oid = con.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN (${liste}) ORDER BY 1, 2`)
  const index = await lecteur.execute<{ table: string, nom: string, definition: string }>(sql`
    SELECT tablename AS table, indexname AS nom, indexdef AS definition FROM pg_indexes WHERE schemaname = 'public' AND tablename IN (${liste}) ORDER BY 1, 2`)
  const declencheurs = await lecteur.execute<{ nom: string, table: string, etat: string, definition: string }>(sql`
    SELECT t.tgname AS nom, c.relname AS table, t.tgenabled::text AS etat, pg_get_triggerdef(t.oid) AS definition
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE NOT t.tgisinternal AND n.nspname = 'public' AND c.relname IN (${liste}) ORDER BY 1`)
  const fonctions = await lecteur.execute<{ nom: string, definition: string, volatilite: string }>(sql`
    SELECT proname AS nom, pg_get_functiondef(oid) AS definition, provolatile::text AS volatilite
    FROM pg_proc WHERE proname IN ('f_unaccent', 'vitrines_explorer_metier_niveau') ORDER BY 1`)
  return { colonnes: colonnes.rows, contraintes: contraintes.rows, index: index.rows, declencheurs: declencheurs.rows, fonctions: fonctions.rows }
}

async function compter(lecteur: Lecteur, requete: SQL): Promise<number> {
  return (await lecteur.execute<{ n: number }>(requete)).rows[0]?.n ?? -1
}

async function empreinteDonnees(lecteur: Lecteur) {
  const lire = async (table: string) => (await lecteur.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM ${sql.raw(table)}`)).rows[0]!.n
  return {
    categories: await lire('explorer_categories'),
    synonymes: await lire('explorer_synonymes'),
    villes: await lire('explorer_villes'),
    variantes: await lire('explorer_villes_variantes'),
    paysOuverts: (await lecteur.execute<{ code: string }>(sql`SELECT code FROM pays WHERE explorer_ouvert ORDER BY code`)).rows.map((p) => p.code),
  }
}

async function litteraux(lecteur: Lecteur, table: string, nom: string): Promise<string[]> {
  const r = await lecteur.execute<{ definition: string }>(sql`
    SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid = ${`public.${table}`}::regclass AND conname = ${nom}`)
  return [...(r.rows[0]?.definition ?? '').matchAll(/'([^']*)'::text/g)].map((m) => m[1]!).filter((valeur) => valeur !== '')
}

describe('migration 0039 : appliquée par drizzle', () => {
  it('should be recorded in the drizzle journal of the database, once, with the date of meta/_journal.json', async () => {
    expect(await compter(db, sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${whenDuJournal()}`)).toBe(1)
  })

  it('should have installed pg_trgm and unaccent, and left every constraint of the touched tables VALIDATED', async () => {
    const extensions = await db.execute<{ extname: string }>(sql`SELECT extname FROM pg_extension WHERE extname IN ('pg_trgm', 'unaccent') ORDER BY 1`)
    const etat = await structure(db)

    expect(extensions.rows.map((e) => e.extname)).toEqual(['pg_trgm', 'unaccent'])
    expect(etat.contraintes.filter((c) => !c.validee).map((c) => `${c.table}.${c.nom}`)).toEqual([])
    expect(etat.declencheurs.map((d) => d.nom)).toContain('vitrines_explorer_metier_niveau')
    expect(etat.fonctions.map((f) => [f.nom, f.volatilite])).toEqual([['f_unaccent', 'i'], ['vitrines_explorer_metier_niveau', 'v']])
  })
})

describe('migration 0039 : rejeu (idempotence)', () => {
  it('should replay without error, loss or duplicate, keep the structure identical, and never overwrite what happened since', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      await tx.execute(sql`UPDATE vitrines SET explorer_metier_id = 'cat-cardiologue', explorer_ville_id = 'ville-cm-douala', explorer_ouvert_le = now(),
        explorer_choisi_le = now(), explorer_exclu_le = now(), explorer_exclusion_motif = 'Contenu non conforme' WHERE id = 'a'`)
      // Modifications de l'administration depuis la migration : un rejeu ne les écrase pas, ne rouvre pas un pays fermé.
      await tx.execute(sql`UPDATE explorer_categories SET libelle = 'Cardiologie', ordre = 99, actif = false WHERE id = 'cat-cardiologue'`)
      await tx.execute(sql`UPDATE pays SET explorer_ouvert = false WHERE code = 'CM'`)
      await tx.execute(sql`DELETE FROM explorer_synonymes WHERE id = (SELECT id FROM explorer_synonymes WHERE terme = 'docteur')`)
      const avant = await structure(tx)
      const donneesAvant = await empreinteDonnees(tx)

      await executer(tx, instructionsUp())

      const apres = await structure(tx)
      const donneesApres = await empreinteDonnees(tx)
      const vitrine = await tx.execute<Record<string, unknown>>(sql`SELECT explorer_metier_id, explorer_ville_id, explorer_exclusion_motif FROM vitrines WHERE id = 'a'`)
      const categorie = await tx.execute<{ libelle: string, ordre: number, actif: boolean }>(sql`SELECT libelle, ordre, actif FROM explorer_categories WHERE id = 'cat-cardiologue'`)

      expect(apres).toEqual(avant)
      // Le synonyme supprimé est RÉINSÉRÉ (ON CONFLICT DO NOTHING ne protège que ce qui existe) : un seul écart, le pays reste fermé.
      expect(donneesApres).toEqual({ ...donneesAvant, synonymes: donneesAvant.synonymes + 1 })
      expect(donneesApres.paysOuverts).toEqual(['BJ', 'CG', 'CI', 'FR', 'GA', 'SN'])
      expect(vitrine.rows[0]).toEqual({ explorer_metier_id: 'cat-cardiologue', explorer_ville_id: 'ville-cm-douala', explorer_exclusion_motif: 'Contenu non conforme' })
      expect(categorie.rows[0]).toEqual({ libelle: 'Cardiologie', ordre: 99, actif: false })
    })
  })

  it('should refuse to run, with a clear message, when a vitrine already holds the username `explorer`, and run again once renamed', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'x', 'explorer')
      const premiere = instructionsUp()[0]!
      const refusee = await refus(tx, premiere)
      await tx.execute(sql`UPDATE vitrines SET username = 'explorer-pro' WHERE id = 'x'`)
      await tx.execute(sql.raw(premiere))

      expect(refusee.code).toBe(RAISE_EXCEPTION)
      expect(refusee.message).toContain('migration 0039 refusee')
      expect(refusee.message).toContain('"explorer"')
    })
  })
})

describe('migration 0039 : retour arrière documenté puis remontée', () => {
  it('should remove EVERYTHING the migration added, restore the 22 e-mail types and the 18 sources, and keep the vitrines', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      // Rattachement posé (aucune date d'Explorer : le garde-fou laisse passer) : la vitrine survit, seul le rattachement part.
      await tx.execute(sql`UPDATE vitrines SET explorer_metier_id = 'cat-cardiologue', explorer_ville_id = 'ville-cm-douala' WHERE id = 'a'`)
      await tx.execute(sql`INSERT INTO emails_transactionnels (id, type, entite_type, entite_id, occurrence) VALUES ('e-explorer', 'utilisateur_explorer_prevenance', 'utilisateur', 'u-a', 'EXPLORER:V1')`)
      await tx.execute(sql`INSERT INTO emails_transactionnels (id, type, entite_type, entite_id, occurrence) VALUES ('e-ancien', 'utilisateur_suspendu', 'utilisateur', 'u-a', '')`)

      await executer(tx, instructionsRollbackPosterieures())
      await executer(tx, instructionsRollback())

      const tables = await tx.execute<{ relname: string }>(sql`SELECT relname FROM pg_class WHERE relkind = 'r' AND relname LIKE 'explorer\\_%'`)
      const colonnesVitrines = await tx.execute<{ column_name: string }>(sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'vitrines' AND column_name LIKE 'explorer\\_%'`)
      const colonnePays = await tx.execute<{ column_name: string }>(sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'pays' AND column_name = 'explorer_ouvert'`)
      const objets = await structure(tx)
      const emails = await tx.execute<{ id: string }>(sql`SELECT id FROM emails_transactionnels ORDER BY id`)
      const journal = await compter(tx, sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${whenDuJournal()}`)
      const sources = await litteraux(tx, 'vues', 'vues_source_check')
      const sourcesAgregats = await litteraux(tx, 'statistiques_jour_sources', 'sjs_source_check')
      const types = await litteraux(tx, 'emails_transactionnels', 'emails_transactionnels_type_check')
      const occurrences = await litteraux(tx, 'emails_transactionnels', 'emails_transactionnels_occurrence_requise_check')

      expect(tables.rows).toEqual([])
      expect(colonnesVitrines.rows).toEqual([])
      expect(colonnePays.rows).toEqual([])
      expect(objets.fonctions).toEqual([])
      expect(objets.declencheurs.map((d) => d.nom)).not.toContain('vitrines_explorer_metier_niveau')
      expect(objets.index.filter((i) => i.nom.includes('explorer'))).toEqual([])
      expect(objets.contraintes.filter((c) => c.nom.includes('explorer') && c.table !== 'emails_transactionnels')).toEqual([])
      expect(objets.contraintes.filter((c) => !c.validee)).toEqual([])
      expect(types.sort()).toEqual([...TYPES_0037].sort())
      expect(occurrences).toHaveLength(9)
      for (const type of EXPLORER_TYPES_EMAIL) expect([...types, ...occurrences], type).not.toContain(type)
      expect(sources).toHaveLength(18)
      expect(sources).not.toContain('explorer')
      expect(sourcesAgregats).toHaveLength(18)
      expect(sourcesAgregats).not.toContain('explorer')
      // Les lignes d'un type retiré partent (elles refuseraient l'ancien CHECK), les autres restent ; la vitrine survit.
      expect(emails.rows.map((e) => e.id)).toEqual(['e-ancien'])
      expect(await compter(tx, sql`SELECT count(*)::int AS n FROM vitrines WHERE id = 'a'`)).toBe(1)
      expect(journal).toBe(0)
    })
  })

  it('should go back UP after the rollback to exactly the same structure, the same seed and the same open countries (up -> rollback -> up)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const avant = await structure(tx)
      const donneesAvant = await empreinteDonnees(tx)

      await executer(tx, instructionsRollbackPosterieures())
      await executer(tx, instructionsRollback())
      const entre = await structure(tx)
      await executer(tx, instructionsUp())
      const donnees0039 = await empreinteDonnees(tx)
      await executer(tx, instructionsUpPosterieures())

      const apres = await structure(tx)
      const donneesApres = await empreinteDonnees(tx)

      expect(entre).not.toEqual(avant)
      expect(apres).toEqual(avant)
      expect(donneesApres).toEqual(donneesAvant)
      // 0039 seule : 40 villes, six pays ; 0041 ajoute la France et ses 14 villes.
      expect(donnees0039).toMatchObject({ categories: 74, villes: 40, variantes: 51, paysOuverts: ['BJ', 'CG', 'CI', 'CM', 'GA', 'SN'] })
      expect(donneesApres).toMatchObject({ categories: 74, villes: 54, variantes: 66, paysOuverts: ['BJ', 'CG', 'CI', 'CM', 'FR', 'GA', 'SN'] })
    })
  })

  it('should back up the rattachement of the vitrines that exist: replay after rollback re-attaches métier and city from the free text', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      await executer(tx, instructionsRollback())
      await executer(tx, instructionsUp())
      const vitrine = await tx.execute<{ explorer_metier_id: string | null, explorer_ville_id: string | null, explorer_texte: string }>(
        sql`SELECT explorer_metier_id, explorer_ville_id, explorer_texte FROM vitrines WHERE id = 'a'`)

      expect(vitrine.rows[0]).toEqual({ explorer_metier_id: 'cat-cardiologue', explorer_ville_id: 'ville-cm-douala', explorer_texte: 'awa test cardiologue  douala' })
    })
  })
})

describe('migration 0039 : garde-fou du retour arrière', () => {
  it.each([
    ['explorer_ouvert_le', sql`explorer_ouvert_le = now()`],
    ['explorer_choisi_le', sql`explorer_choisi_le = now()`],
    ['explorer_prevenu_le', sql`explorer_prevenu_le = now()`],
    ['explorer_exclu_le', sql`explorer_exclu_le = now(), explorer_exclusion_motif = 'Contenu non conforme'`],
  ])('should REFUSE the rollback when a vitrine holds %s (choice, notice or moderation decision would be lost), and lose nothing', async (_colonne, affectation) => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      await tx.execute(sql`UPDATE vitrines SET ${affectation} WHERE id = 'a'`)
      const garde = instructionsRollback()[0]!
      const refusee = await refus(tx, garde)

      expect(refusee.code).toBe(RAISE_EXCEPTION)
      expect(refusee.message).toContain('rollback 0039 refuse')
      expect(await compter(tx, sql`SELECT count(*)::int AS n FROM explorer_categories`)).toBe(74)
    })
  })

  it('should REFUSE the rollback when a visit from the source `explorer` or its daily aggregate exists (the old CHECK would reject it)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await creerVitrine(tx, 'a')
      await tx.execute(sql`INSERT INTO statistiques_jour_sources (vitrine_id, jour, source, visites) VALUES ('a', '2026-12-22', 'explorer', 1)`)
      const garde = instructionsRollback()[0]!
      const agregat = await refus(tx, garde)
      await tx.execute(sql`DELETE FROM statistiques_jour_sources WHERE vitrine_id = 'a'`)
      await tx.execute(sql`INSERT INTO vues (id, vitrine_id, jour, empreinte, page_type, source, appareil) VALUES ('vue-1', 'a', '2026-12-22', ${'b'.repeat(64)}, 'accueil', 'explorer', 'mobile')`)
      const vue = await refus(tx, garde)
      await tx.execute(sql`DELETE FROM vues WHERE id = 'vue-1'`)
      await tx.execute(sql.raw(garde))

      expect(agregat.code).toBe(RAISE_EXCEPTION)
      expect(vue.code).toBe(RAISE_EXCEPTION)
      expect(agregat.message).toContain('rollback 0039 refuse')
    })
  })
})

describe('migration 0039 : la base commune n\'en garde aucune trace', () => {
  it('should hold the migration state after every test above (tables, seven open countries, no stray row)', async () => {
    const donnees = await empreinteDonnees(db)

    expect(donnees).toMatchObject({ categories: 74, villes: 54, variantes: 66, paysOuverts: ['BJ', 'CG', 'CI', 'CM', 'FR', 'GA', 'SN'] })
    expect(await compter(db, sql`SELECT count(*)::int AS n FROM vitrines WHERE explorer_ouvert_le IS NOT NULL OR explorer_choisi_le IS NOT NULL OR explorer_exclu_le IS NOT NULL`)).toBe(0)
    expect(await compter(db, sql`SELECT count(*)::int AS n FROM explorer_categories WHERE id LIKE 't-%'`)).toBe(0)
    const colonnes = await db.execute<{ column_name: string }>(sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'vitrines' AND column_name LIKE 'explorer\\_%'`)
    expect(colonnes.rows.map((c) => c.column_name).sort()).toEqual([...COLONNES_VITRINES, 'explorer_avis_vu_le'].sort())
  })
})
