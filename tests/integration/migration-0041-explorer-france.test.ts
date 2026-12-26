import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { normaliserTerme } from '../../shared/explorer'
import { db } from '../../server/utils/db'
import { rejet } from './support/erreurs'

// Explorer en France : migration 0041 (données seulement). La base de test est migrée depuis zéro : elle prouve l'état d'une base NEUVE.
// L'état de la PRODUCTION avant 0041 (France déjà ouverte à la main, aucune ville, deux vitrines ouvertes sans ville rattachée) est
// reconstitué par le bloc ROLLBACK documenté. Tout s'exécute dans une transaction TOUJOURS annulée : aucune trace dans la base commune.

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../server/db/migrations')
const MARQUEUR_RUPTURE = '@@RUPTURE@@'
const IDX = 41
const OUVERTURE = '2026-12-23 09:00:00+00'
const VILLES = [
  ['ville-fr-paris', 'paris', 'Paris'],
  ['ville-fr-marseille', 'marseille', 'Marseille'],
  ['ville-fr-lyon', 'lyon', 'Lyon'],
  ['ville-fr-toulouse', 'toulouse', 'Toulouse'],
  ['ville-fr-nice', 'nice', 'Nice'],
  ['ville-fr-nantes', 'nantes', 'Nantes'],
  ['ville-fr-montpellier', 'montpellier', 'Montpellier'],
  ['ville-fr-strasbourg', 'strasbourg', 'Strasbourg'],
  ['ville-fr-bordeaux', 'bordeaux', 'Bordeaux'],
  ['ville-fr-lille', 'lille', 'Lille'],
  ['ville-fr-rennes', 'rennes', 'Rennes'],
  ['ville-fr-grenoble', 'grenoble', 'Grenoble'],
  ['ville-fr-fresnes', 'fresnes', 'Fresnes'],
  ['ville-fr-livry-gargan', 'livry-gargan', 'Livry-Gargan'],
] as const

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Lecteur = Pick<typeof db, 'execute'>
class AnnulationVolontaire extends Error {}

function contenu(): string {
  const fichiers = readdirSync(MIGRATIONS_DIR).filter((f) => f.startsWith('0041_') && f.endsWith('.sql'))
  if (fichiers.length !== 1) throw new Error(`Une seule migration 0041_ est attendue, reçu : ${fichiers.join(', ') || 'aucune'}.`)
  return readFileSync(path.join(MIGRATIONS_DIR, fichiers[0]!), 'utf-8')
}

/** Instructions du « up » telles que drizzle-kit migrate les découpe (marqueurs), commentaires de ligne retirés. */
function instructionsUp(): string[] {
  const texte = contenu()
  return texte
    .slice(0, texte.indexOf('\n-- ROLLBACK'))
    .replaceAll('--> statement-breakpoint', `\n${MARQUEUR_RUPTURE}\n`)
    .split('\n').filter((ligne) => !ligne.trimStart().startsWith('--')).join('\n')
    .split(MARQUEUR_RUPTURE).map((i) => i.trim().replace(/;$/, '')).filter((i) => i !== '')
}

/** Bloc ROLLBACK commenté (entre BEGIN; et COMMIT;), une instruction par ligne. */
function instructionsRollback(): string[] {
  const lignes = contenu().split('\n')
  const debut = lignes.findIndex((l) => l.trim() === '-- BEGIN;')
  const fin = lignes.findIndex((l) => l.trim() === '-- COMMIT;')
  if (debut === -1 || fin <= debut) throw new Error('Bloc ROLLBACK BEGIN/COMMIT introuvable.')
  return lignes.slice(debut + 1, fin).map((l) => l.replace(/^--\s?/, '').trim()).filter((l) => l !== '')
}

interface EntreeJournal { idx: number, tag: string, when: number }
function journal(): EntreeJournal[] {
  return (JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf-8')) as { entries: EntreeJournal[] }).entries
}
function whenDuJournal(): number {
  const entree = journal().find((e) => e.idx === IDX)
  if (!entree) throw new Error(`Aucune entrée idx ${IDX} dans meta/_journal.json.`)
  return entree.when
}

async function executer(tx: Tx, instructions: string[]): Promise<void> {
  for (const instruction of instructions) await tx.execute(sql.raw(instruction))
}

async function dansTransactionAnnulee(corps: (tx: Tx) => Promise<void>): Promise<void> {
  const erreur = await rejet(db.transaction(async (tx) => {
    await corps(tx)
    throw new AnnulationVolontaire('annulation volontaire de la transaction de test')
  }))
  if (!(erreur.brute instanceof AnnulationVolontaire)) throw erreur.brute
}

async function creerVitrine(tx: Tx, id: string, ville: string | null, pays: string | null, villeId: string | null = null): Promise<void> {
  await tx.execute(sql`INSERT INTO users (id, name, email) VALUES (${`u-${id}`}, ${`Compte ${id}`}, ${`${id}@exemple.test`})`)
  await tx.execute(sql`INSERT INTO vitrines (id, user_id, username, prenom, nom, metier, ville, pays, explorer_ville_id, updated_at)
    VALUES (${id}, ${`u-${id}`}, ${`v-${id}`}, 'Awa', 'Test', 'Cardiologue', ${ville}, ${pays}, ${villeId}, '2026-12-20 08:00:00+00')`)
}

/** Lignes complètes (toutes colonnes, en JSON) : « rien n'a changé » veut dire aucune colonne d'aucune ligne. */
async function lignes(lecteur: Lecteur, table: 'vitrines' | 'pays' | 'explorer_villes' | 'explorer_villes_variantes'): Promise<Array<Record<string, unknown>>> {
  const cle = table === 'pays' ? 'code' : 'id'
  const r = await lecteur.execute<{ ligne: Record<string, unknown> }>(sql.raw(`SELECT to_jsonb(t) AS ligne FROM ${table} t ORDER BY t.${cle}`))
  return r.rows.map((l) => l.ligne)
}
async function etat(lecteur: Lecteur) {
  return {
    vitrines: await lignes(lecteur, 'vitrines'), pays: await lignes(lecteur, 'pays'),
    villes: await lignes(lecteur, 'explorer_villes'), variantes: await lignes(lecteur, 'explorer_villes_variantes'),
  }
}
async function franceOuverte(lecteur: Lecteur): Promise<boolean | undefined> {
  return (await lecteur.execute<{ o: boolean }>(sql`SELECT explorer_ouvert AS o FROM pays WHERE code = 'FR'`)).rows[0]?.o
}
async function villesFrancaises(lecteur: Lecteur) {
  return (await lecteur.execute<{ id: string, slug: string, libelle: string, actif: boolean }>(sql`SELECT id, slug, libelle, actif FROM explorer_villes WHERE pays_code = 'FR' ORDER BY id`)).rows
}
async function villesDesVitrines(tx: Tx): Promise<Record<string, string | null>> {
  const r = await tx.execute<{ id: string, v: string | null }>(sql`SELECT id, explorer_ville_id AS v FROM vitrines`)
  return Object.fromEntries(r.rows.map((l) => [l.id, l.v]))
}

/** Production avant 0041 : France ouverte à la main, aucune ville française, deux vitrines réelles ouvertes, sans ville rattachée. */
async function etatProductionAvant0041(tx: Tx): Promise<void> {
  await executer(tx, instructionsRollback())
  await tx.execute(sql`UPDATE pays SET explorer_ouvert = true WHERE code = 'FR'`)
  await creerVitrine(tx, 'fresnes', 'Fresnes', 'FR')
  await creerVitrine(tx, 'livry', 'Livry-Gargan', 'FR')
  await tx.execute(sql`UPDATE vitrines SET explorer_ouvert_le = ${OUVERTURE} WHERE id IN ('fresnes', 'livry')`)
}

describe('migration 0041 : base neuve', () => {
  it('should have France open to Explorer, with its active cities and one variant per name', async () => {
    expect(await franceOuverte(db)).toBe(true)
    expect(await villesFrancaises(db)).toEqual(VILLES.map(([id, slug, libelle]) => ({ id, slug, libelle, actif: true })).sort((a, b) => (a.id < b.id ? -1 : 1)))
    const variantes = (await db.execute<{ ville_id: string, terme_normalise: string }>(sql`SELECT ville_id, terme_normalise FROM explorer_villes_variantes WHERE pays_code = 'FR'`)).rows
    for (const [id, , libelle] of VILLES) expect(variantes, libelle).toContainEqual({ ville_id: id, terme_normalise: normaliserTerme(libelle) })
    expect(variantes).toContainEqual({ ville_id: 'ville-fr-livry-gargan', terme_normalise: 'livry gargan' })
  })

  it('should open no other country and leave the 40 cities of the six other countries as they were', async () => {
    const ouverts = await db.execute<{ code: string }>(sql`SELECT code FROM pays WHERE explorer_ouvert ORDER BY code`)
    const autres = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM explorer_villes WHERE pays_code <> 'FR'`)
    expect(ouverts.rows.map((p) => p.code)).toEqual(['BJ', 'CG', 'CI', 'CM', 'FR', 'GA', 'SN'])
    expect(autres.rows[0]?.n).toBe(40)
  })
})

describe('migration 0041 : journal drizzle et forme', () => {
  it('should be registered once in the database and follow 0040 in the journal, with a chained snapshot and no schema change', async () => {
    const entrees = journal()
    expect(entrees.map((e) => e.idx)).toEqual(entrees.map((_, i) => i))
    expect(entrees[IDX]?.tag).toMatch(/^0041_/)
    // drizzle ne joue une migration que si sa date est postérieure à la dernière jouée : une date antérieure serait ignorée en production.
    expect(whenDuJournal()).toBeGreaterThan(entrees[IDX - 1]!.when)
    const r = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${whenDuJournal()}`)
    expect(r.rows[0]?.n).toBe(1)

    const instantane = (n: string) => JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, `meta/${n}_snapshot.json`), 'utf-8')) as { id: string, prevId: string }
    const { id: id40, prevId: _p40, ...schema40 } = instantane('0040')
    const { id: _id41, prevId: prev41, ...schema41 } = instantane('0041')
    expect(prev41).toBe(id40)
    expect(schema41).toEqual(schema40)
  })

  it('should hold only INSERT and UPDATE (no DDL, so no table lock nor rewrite), and never name a date of Explorer', () => {
    const instructions = instructionsUp()
    for (const i of instructions) expect(i).toMatch(/^(INSERT INTO|UPDATE) /)
    const texte = instructions.join('\n')
    expect(texte).not.toMatch(/\b(ALTER|CREATE|DROP|DELETE|TRUNCATE|LOCK)\b/)
    expect(texte).not.toMatch(/explorer_(ouvert_le|choisi_le|prevenu_le|exclu_le|avis_vu_le)|updated_at/)
    for (const i of instructions.filter((x) => x.startsWith('INSERT'))) expect(i).toMatch(/ON CONFLICT DO NOTHING$/)
  })
})

describe('migration 0041 : jouée sur l’état de la production', () => {
  it('should add the cities, attach the two real vitrines, and change nothing else (France already open, dates, updated_at)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await etatProductionAvant0041(tx)
      expect(await villesFrancaises(tx)).toEqual([])
      const avant = await etat(tx)

      await executer(tx, instructionsUp())

      const apres = await etat(tx)
      expect(await villesFrancaises(tx)).toHaveLength(VILLES.length)
      expect(await villesDesVitrines(tx)).toEqual({ fresnes: 'ville-fr-fresnes', livry: 'ville-fr-livry-gargan' })
      expect(apres.pays).toEqual(avant.pays)
      const attendues: Record<string, string> = { fresnes: 'ville-fr-fresnes', livry: 'ville-fr-livry-gargan' }
      expect(apres.vitrines).toEqual(avant.vitrines.map((v) => ({ ...v, explorer_ville_id: attendues[String(v.id)] })))
    })
  })

  it('should attach on an exact normalised match only, in France only, and never overwrite an existing attachment', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await executer(tx, instructionsRollback())
      await creerVitrine(tx, 'casse', '  PARIS ', 'FR')
      await creerVitrine(tx, 'sans-tiret', 'livry   gargan', 'FR')
      await creerVitrine(tx, 'accent', 'Montpéllier', 'FR')
      await creerVitrine(tx, 'inconnue', 'Paris 15e', 'FR')
      await creerVitrine(tx, 'sans-ville', null, 'FR')
      await creerVitrine(tx, 'sans-pays', 'Paris', null)
      await creerVitrine(tx, 'autre-pays', 'Paris', 'CM')
      await creerVitrine(tx, 'non-rattachee-cm', 'Douala', 'CM')
      await creerVitrine(tx, 'deja', 'Lyon', 'FR', 'ville-cm-douala')

      await executer(tx, instructionsUp())

      expect(await villesDesVitrines(tx)).toEqual({
        'casse': 'ville-fr-paris', 'sans-tiret': 'ville-fr-livry-gargan', 'accent': 'ville-fr-montpellier',
        'inconnue': null, 'sans-ville': null, 'sans-pays': null, 'autre-pays': null, 'non-rattachee-cm': null, 'deja': 'ville-cm-douala',
      })
    })
  })

  it('should open no vitrine', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await executer(tx, instructionsRollback())
      await creerVitrine(tx, 'fermee', 'Paris', 'FR')
      await executer(tx, instructionsUp())
      const r = await tx.execute(sql`SELECT explorer_ville_id, explorer_ouvert_le, explorer_choisi_le, explorer_prevenu_le FROM vitrines WHERE id = 'fermee'`)
      expect(r.rows).toEqual([{ explorer_ville_id: 'ville-fr-paris', explorer_ouvert_le: null, explorer_choisi_le: null, explorer_prevenu_le: null }])
    })
  })

  it('should reuse a city added by hand under another id: no duplicate, its spellings and its vitrines go to it', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await executer(tx, instructionsRollback())
      await tx.execute(sql`INSERT INTO explorer_villes (id, pays_code, slug, libelle) VALUES ('a-la-main', 'FR', 'fresnes', 'Fresnes')`)
      await creerVitrine(tx, 'fresnes', 'Fresnes', 'FR')

      await executer(tx, instructionsUp())

      expect((await villesFrancaises(tx)).filter((v) => v.slug === 'fresnes').map((v) => v.id)).toEqual(['a-la-main'])
      expect(await villesDesVitrines(tx)).toEqual({ fresnes: 'a-la-main' })
    })
  })
})

describe('migration 0041 : rejeu', () => {
  it('should change nothing on a second pass (every column of vitrines, pays, cities and variants)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await etatProductionAvant0041(tx)
      await executer(tx, instructionsUp())
      const premier = await etat(tx)
      await executer(tx, instructionsUp())
      expect(await etat(tx)).toEqual(premier)
    })
  })

  it('should not undo what the administration did since: France closed again, city deactivated or renamed', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await tx.execute(sql`UPDATE pays SET explorer_ouvert = false WHERE code = 'FR'`)
      await tx.execute(sql`UPDATE explorer_villes SET actif = false, libelle = 'Nice (06)' WHERE id = 'ville-fr-nice'`)
      await creerVitrine(tx, 'nicoise', 'Nice', 'FR')
      const avant = await etat(tx)
      await executer(tx, instructionsUp())
      // Y compris la vitrine niçoise : une ville désactivée n'est jamais rattachée.
      expect(await etat(tx)).toEqual(avant)
    })
  })
})

describe('migration 0041 : retour arrière documenté puis remontée', () => {
  it('should close France and remove its cities on a fresh database, then come back up to exactly the same state', async () => {
    await dansTransactionAnnulee(async (tx) => {
      const avant = await etat(tx)
      await executer(tx, instructionsRollback())
      expect(await franceOuverte(tx)).toBe(false)
      expect(await villesFrancaises(tx)).toEqual([])
      const autres = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM explorer_villes`)
      expect(autres.rows[0]?.n).toBe(40)
      const lignesJournal = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${whenDuJournal()}`)
      expect(lignesJournal.rows[0]?.n).toBe(0)
      await executer(tx, instructionsUp())
      expect(await etat(tx)).toEqual(avant)
    })
  })

  it('should return production to its exact previous state: France stays open because opened vitrines live there', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await etatProductionAvant0041(tx)
      const avant = await etat(tx)
      await executer(tx, instructionsUp())
      await executer(tx, instructionsRollback())
      expect(await etat(tx)).toEqual(avant)
      expect(await franceOuverte(tx)).toBe(true)
    })
  })

  it('should leave no trace in the common database', async () => {
    expect(await franceOuverte(db)).toBe(true)
    expect(await villesFrancaises(db)).toHaveLength(VILLES.length)
    expect((await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM vitrines`)).rows[0]?.n).toBe(0)
  })
})
