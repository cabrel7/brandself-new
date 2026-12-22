import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { rejet } from './support/erreurs'

// Explorer, côté studio : migration 0040. Rejeu, rétro-remplissage (rattachement métier/ville sans écraser un choix explicite),
// absence d'ouverture automatique, retour arrière documenté (bloc ROLLBACK exécuté tel quel) puis remontée. Tout s'exécute dans une
// transaction TOUJOURS annulée (le DDL de PostgreSQL est transactionnel) : la base de test n'en garde aucune trace.

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../server/db/migrations')
const MARQUEUR_RUPTURE = '@@RUPTURE@@'
const COLONNE = 'explorer_avis_vu_le'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
class AnnulationVolontaire extends Error {}

function contenu(): string {
  const fichiers = readdirSync(MIGRATIONS_DIR).filter((f) => f.startsWith('0040_') && f.endsWith('.sql'))
  if (fichiers.length !== 1) throw new Error(`Une seule migration 0040_ est attendue, reçu : ${fichiers.join(', ') || 'aucune'}.`)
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

function whenDuJournal(): number {
  const { entries } = JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf-8')) as { entries: Array<{ idx: number, when: number }> }
  return entries.find((e) => e.idx === 40)!.when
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

interface Semis { id: string, metier: string, ville: string | null, pays: string | null }

async function creerVitrine(tx: Tx, v: Semis): Promise<void> {
  await tx.execute(sql`INSERT INTO users (id, name, email) VALUES (${`u-${v.id}`}, ${`Compte ${v.id}`}, ${`${v.id}@exemple.test`})`)
  await tx.execute(sql`INSERT INTO vitrines (id, user_id, username, prenom, nom, metier, ville, pays)
    VALUES (${v.id}, ${`u-${v.id}`}, ${`v-${v.id}`}, 'Awa', 'Test', ${v.metier}, ${v.ville}, ${v.pays})`)
}

interface Etat {
  id: string
  explorer_metier_id: string | null
  explorer_ville_id: string | null
  explorer_ouvert_le: string | null
  explorer_choisi_le: string | null
  explorer_prevenu_le: string | null
  explorer_exclu_le: string | null
  explorer_exclusion_motif: string | null
  explorer_avis_vu_le: string | null
  updated_at: string
}

/** Toutes les colonnes d'état d'Explorer des vitrines (dates en texte : comparaison exacte, jamais d'arrondi). */
async function etats(tx: Tx): Promise<Etat[]> {
  const r = await tx.execute<Etat>(sql`
    SELECT id, explorer_metier_id, explorer_ville_id, explorer_ouvert_le::text, explorer_choisi_le::text, explorer_prevenu_le::text,
      explorer_exclu_le::text, explorer_exclusion_motif, explorer_avis_vu_le::text, updated_at::text
    FROM vitrines ORDER BY id`)
  return r.rows
}

/** Semis : un cas par ligne ; l'avis vu et les dates d'Explorer sont posés ensuite, à part. */
const SEMIS: Semis[] = [
  { id: 'a-libelle', metier: 'Cardiologue', ville: 'Douala', pays: 'CM' },
  { id: 'b-libelle-normalise', metier: '  médecin   GÉNÉRALISTE ', ville: ' yaoundé ', pays: 'CM' },
  { id: 'c-synonyme', metier: 'Docteur', ville: 'Port Gentil', pays: 'GA' },
  { id: 'd-autre-pays', metier: 'Plombière', ville: 'Douala', pays: 'SN' },
  { id: 'e-metier-inconnu', metier: 'Astronaute', ville: 'Dakar', pays: 'SN' },
  { id: 'f-sans-pays', metier: 'Cardiologue', ville: 'Douala', pays: null },
  { id: 'g-sans-ville', metier: 'Cardiologue', ville: null, pays: 'CM' },
  { id: 'h-explicite', metier: 'Cardiologue', ville: 'Douala', pays: 'CM' },
  { id: 'i-explicite-autre-ville', metier: 'Pédiatre', ville: 'Douala', pays: 'CM' },
  { id: 'j-domaine', metier: 'Santé', ville: 'Dakar', pays: 'SN' },
]

async function semer(tx: Tx): Promise<void> {
  for (const v of SEMIS) await creerVitrine(tx, v)
  // Choix explicites du professionnel : jamais écrasés (métier ET ville qui ne correspondent PAS au texte libre).
  await tx.execute(sql`UPDATE vitrines SET explorer_metier_id = 'cat-dentiste', explorer_ville_id = 'ville-cm-yaounde' WHERE id = 'h-explicite'`)
  await tx.execute(sql`UPDATE vitrines SET explorer_metier_id = 'cat-dentiste' WHERE id = 'i-explicite-autre-ville'`)
  // États d'Explorer variés : ouverte, choisie, prévenue, exclue, avis déjà vu.
  await tx.execute(sql`UPDATE vitrines SET explorer_ouvert_le = '2026-12-01 10:00:00+00', explorer_choisi_le = '2026-12-01 10:00:00+00',
    explorer_avis_vu_le = '2026-12-02 08:30:00+00' WHERE id = 'a-libelle'`)
  await tx.execute(sql`UPDATE vitrines SET explorer_prevenu_le = '2026-12-03 09:00:00+00' WHERE id = 'b-libelle-normalise'`)
  await tx.execute(sql`UPDATE vitrines SET explorer_exclu_le = '2026-12-04 09:00:00+00', explorer_exclusion_motif = 'Vitrine de démonstration' WHERE id = 'c-synonyme'`)
}

/** Retire la colonne ajoutée : état « avant 0040 » (la base de test est migrée, donc 0040 est déjà appliquée). */
async function colonnePresente(tx: Tx): Promise<boolean> {
  const r = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'vitrines' AND column_name = ${COLONNE}`)
  return r.rows[0]?.n === 1
}

async function descriptionColonne(tx: Tx): Promise<{ type: string, nullable: string, defaut: string | null, commentaire: string | null }> {
  const r = await tx.execute<{ type: string, nullable: string, defaut: string | null, commentaire: string | null }>(sql`
    SELECT c.data_type AS type, c.is_nullable AS nullable, c.column_default AS defaut,
      col_description('public.vitrines'::regclass, c.ordinal_position) AS commentaire
    FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name = 'vitrines' AND c.column_name = ${COLONNE}`)
  return r.rows[0]!
}

describe('migration 0040 : appliquée par drizzle', () => {
  it('should be recorded in the drizzle journal of the database, once, with the date of meta/_journal.json', async () => {
    const r = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${whenDuJournal()}`)

    expect(r.rows[0]?.n).toBe(1)
  })

  it('should have added explorer_avis_vu_le: timestamptz, nullable, no default, documented', async () => {
    const colonne = await descriptionColonne(db as unknown as Tx)

    expect(colonne).toMatchObject({ type: 'timestamp with time zone', nullable: 'YES', defaut: null })
    expect(colonne.commentaire).toMatch(/Explorer/)
  })
})

describe('migration 0040 : rétro-remplissage du rattachement', () => {
  it('should attach the vitrines without attachment (label, synonym, country-scoped city) and leave every other row untouched', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await semer(tx)
      const avant = Object.fromEntries((await etats(tx)).map((e) => [e.id, e]))

      await executer(tx, instructionsUp())
      const apres = Object.fromEntries((await etats(tx)).map((e) => [e.id, e]))

      const rattachement = (id: string) => [apres[id]!.explorer_metier_id, apres[id]!.explorer_ville_id]
      // Libellé de métier ; ville du bon pays.
      expect(rattachement('a-libelle')).toEqual(['cat-cardiologue', 'ville-cm-douala'])
      // Normalisation (espaces, casse, accents) du métier comme de la ville.
      expect(rattachement('b-libelle-normalise')).toEqual(['cat-medecin-generaliste', 'ville-cm-yaounde'])
      // Synonyme « docteur » ; variante « Port Gentil » (sans tiret) du Gabon.
      expect(rattachement('c-synonyme')).toEqual(['cat-medecin-generaliste', 'ville-ga-port-gentil'])
      // Ville d'un AUTRE pays (Douala déclarée au Sénégal) : jamais rattachée ; le métier (synonyme « plombière »), lui, l'est.
      expect(rattachement('d-autre-pays')).toEqual(['cat-plombier', null])
      // Métier inconnu : jamais deviné ; la ville du Sénégal est rattachée.
      expect(rattachement('e-metier-inconnu')).toEqual([null, 'ville-sn-dakar'])
      // Sans pays : aucune ville ; sans ville : aucune ville.
      expect(rattachement('f-sans-pays')).toEqual(['cat-cardiologue', null])
      expect(rattachement('g-sans-ville')).toEqual(['cat-cardiologue', null])
      // Un domaine (niveau 1) n'est pas un métier.
      expect(apres['j-domaine']!.explorer_metier_id).toBeNull()
      // Rattachement explicite : intact, même s'il ne correspond pas au texte libre.
      expect(apres['h-explicite']).toEqual(avant['h-explicite'])
      expect(rattachement('h-explicite')).toEqual(['cat-dentiste', 'ville-cm-yaounde'])
      // Métier explicite conservé ; la ville, elle, était vide : rattachée.
      expect(apres['i-explicite-autre-ville']!.explorer_metier_id).toBe('cat-dentiste')
      expect(apres['i-explicite-autre-ville']!.explorer_ville_id).toBe('ville-cm-douala')
    })
  })

  it('should never touch the opening, choice, notice, exclusion, notice-seen dates nor updated_at (no automatic opening)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await semer(tx)
      const avant = await etats(tx)

      await executer(tx, instructionsUp())
      const apres = await etats(tx)

      const sansRattachement = ({ explorer_metier_id: _m, explorer_ville_id: _v, ...reste }: Etat) => reste
      expect(apres.map(sansRattachement)).toEqual(avant.map(sansRattachement))
      // Rien n'a été ouvert : une seule vitrine du semis l'était déjà.
      const ouvertes = await tx.execute<{ id: string }>(sql`SELECT id FROM vitrines WHERE explorer_ouvert_le IS NOT NULL`)
      expect(ouvertes.rows).toEqual([{ id: 'a-libelle' }])
    })
  })

  it('should be idempotent: a second pass changes nothing (rows, structure of the column)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await semer(tx)
      await executer(tx, instructionsUp())
      const premier = await etats(tx)
      const colonne = await descriptionColonne(tx)

      await executer(tx, instructionsUp())
      const second = await etats(tx)

      expect(second).toEqual(premier)
      expect(await descriptionColonne(tx)).toEqual(colonne)
    })
  })

  it('should never overwrite a choice the professional makes AFTER a first pass (replay keeps it)', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await semer(tx)
      await executer(tx, instructionsUp())
      // Le professionnel change de métier et de ville dans le studio : la migration rejouée ne revient pas dessus.
      await tx.execute(sql`UPDATE vitrines SET explorer_metier_id = 'cat-dentiste', explorer_ville_id = 'ville-cm-yaounde' WHERE id = 'a-libelle'`)

      await executer(tx, instructionsUp())

      const r = await tx.execute<{ explorer_metier_id: string, explorer_ville_id: string }>(sql`SELECT explorer_metier_id, explorer_ville_id FROM vitrines WHERE id = 'a-libelle'`)
      expect(r.rows[0]).toEqual({ explorer_metier_id: 'cat-dentiste', explorer_ville_id: 'ville-cm-yaounde' })
    })
  })
})

describe('migration 0040 : retour arrière documenté puis remontée', () => {
  it('should drop the column and the journal row with the documented block, then come back up with the data and the column intact', async () => {
    await dansTransactionAnnulee(async (tx) => {
      await semer(tx)
      await executer(tx, instructionsUp())
      const avantRetour = await etats(tx)
      expect(await colonnePresente(tx)).toBe(true)

      await executer(tx, instructionsRollback())

      expect(await colonnePresente(tx)).toBe(false)
      const journal = await tx.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${whenDuJournal()}`)
      expect(journal.rows[0]?.n).toBe(0)
      // Les colonnes d'Explorer de 0039 et leurs données ne sont pas touchées par le retour arrière de 0040.
      const intact = await tx.execute<{ id: string, explorer_metier_id: string | null, explorer_ouvert_le: string | null }>(sql`
        SELECT id, explorer_metier_id, explorer_ouvert_le::text FROM vitrines ORDER BY id`)
      expect(intact.rows).toEqual(avantRetour.map((e) => ({ id: e.id, explorer_metier_id: e.explorer_metier_id, explorer_ouvert_le: e.explorer_ouvert_le })))

      // Remontée : la colonne revient vide (perte documentée), et rien d'autre ne bouge.
      await executer(tx, instructionsUp())
      expect(await colonnePresente(tx)).toBe(true)
      const remontee = await etats(tx)
      expect(remontee).toEqual(avantRetour.map((e) => ({ ...e, explorer_avis_vu_le: null })))
      expect(await descriptionColonne(tx)).toMatchObject({ type: 'timestamp with time zone', nullable: 'YES', defaut: null })
    })
  })

  it('should leave the common database as migrated (column present, journal row present): nothing committed by the tests above', async () => {
    const colonne = await descriptionColonne(db as unknown as Tx)
    const journal = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations WHERE created_at = ${whenDuJournal()}`)
    const semis = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM vitrines WHERE id IN (${sql.join(SEMIS.map((s) => sql`${s.id}`), sql`, `)})`)

    expect(colonne).toMatchObject({ nullable: 'YES', defaut: null })
    expect(journal.rows[0]?.n).toBe(1)
    expect(semis.rows[0]?.n).toBe(0)
  })
})
