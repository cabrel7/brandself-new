import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Explorer, côté studio : migration 0040, lue comme TEXTE (aucune base). L'exécution réelle (rattachement, rejeu, retour arrière puis
// remontée) est prouvée par tests/integration/migration-0040-explorer-studio.test.ts.

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../server/db/migrations')
const SCHEMA = path.resolve(import.meta.dirname, '../../shared/db/schema.ts')
const TAG = '0040_explorer_studio'
const MARQUEUR = '--> statement-breakpoint'

const sqlComplet = readFileSync(path.join(MIGRATIONS_DIR, `${TAG}.sql`), 'utf-8')
const indiceRollback = sqlComplet.indexOf('-- ROLLBACK')
const up = sqlComplet.slice(0, indiceRollback)
const rollback = sqlComplet.slice(indiceRollback)
const sql0039 = readFileSync(path.join(MIGRATIONS_DIR, '0039_explorer_v1_annuaire.sql'), 'utf-8')

interface EntreeJournal { idx: number, tag: string, when: number, breakpoints: boolean }
const journal = (JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf-8')) as { entries: EntreeJournal[] }).entries

function sansCommentaires(texte: string): string {
  return texte.split('\n').filter((ligne) => !ligne.trimStart().startsWith('--')).join('\n')
}

/** Instructions du « up » telles que drizzle-kit migrate les découpe (marqueurs), sans commentaires de ligne. */
function instructions(): string[] {
  return up.split(MARQUEUR).map((morceau) => sansCommentaires(morceau).trim()).filter((i) => i !== '')
}

/** Les deux UPDATE de rétro-remplissage d'un fichier, avec leur `WITH` éventuel, espaces normalisés. */
function retroRemplissage(texte: string): string[] {
  const corps = sansCommentaires(texte.slice(0, texte.indexOf('-- ROLLBACK') === -1 ? undefined : texte.indexOf('-- ROLLBACK')))
  const trouves = corps.match(/(?:WITH "candidats"[\s\S]*?)?UPDATE "vitrines" v SET "explorer_(?:metier|ville)_id"[\s\S]*?;/g) ?? []
  return trouves.map((t) => t.replace(/\s+/g, ' ').trim())
}

describe('migration 0040 : fichiers et journal drizzle', () => {
  it('should exist once with its snapshot, registered right after 0039 with a later date', () => {
    expect(readdirSync(MIGRATIONS_DIR).filter((f) => f.startsWith('0040_'))).toEqual([`${TAG}.sql`])
    expect(existsSync(path.join(MIGRATIONS_DIR, 'meta/0040_snapshot.json'))).toBe(true)
    expect(journal.map((e) => e.idx)).toEqual(journal.map((_, i) => i))
    expect(journal[39]).toMatchObject({ idx: 39, tag: '0039_explorer_v1_annuaire' })
    expect(journal[40]).toMatchObject({ idx: 40, tag: TAG, breakpoints: true })
    expect(journal[40]!.when).toBeGreaterThan(journal[39]!.when)
    for (const entree of journal) expect(existsSync(path.join(MIGRATIONS_DIR, `${entree.tag}.sql`)), entree.tag).toBe(true)
  })

  it('should chain its snapshot to the one of 0039 and add exactly one column to vitrines, nothing else', () => {
    interface Colonne { type: string, notNull: boolean, default?: unknown }
    interface Snapshot { id: string, prevId: string, tables: Record<string, { columns: Record<string, Colonne> }> }
    const lire = (nom: string) => JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, `meta/${nom}`), 'utf-8')) as Snapshot
    const precedent = lire('0039_snapshot.json')
    const courant = lire('0040_snapshot.json')

    expect(courant.prevId).toBe(precedent.id)
    expect(Object.keys(courant.tables)).toEqual(Object.keys(precedent.tables))
    for (const [table, def] of Object.entries(courant.tables)) {
      const avant = Object.keys(precedent.tables[table]!.columns)
      const apres = Object.keys(def.columns).filter((c) => !avant.includes(c))
      expect(apres, table).toEqual(table === 'public.vitrines' ? ['explorer_avis_vu_le'] : [])
      expect(avant.filter((c) => !(c in def.columns)), table).toEqual([])
    }
    expect(courant.tables['public.vitrines']!.columns['explorer_avis_vu_le']).toMatchObject({ type: 'timestamp with time zone', notNull: false })
    expect(courant.tables['public.vitrines']!.columns['explorer_avis_vu_le']).not.toHaveProperty('default')
  })

  it('should declare the column in shared/db/schema.ts, nullable, without default', () => {
    const schema = readFileSync(SCHEMA, 'utf-8')
    expect(schema).toMatch(/explorerAvisVuLe: timestamp\('explorer_avis_vu_le', \{ withTimezone: true \}\),/)
  })
})

describe('migration 0040 : forme du up (instantané, idempotent, sans perte)', () => {
  it('should add the column NULLABLE, without DEFAULT, guarded by IF NOT EXISTS (metadata only, no table rewrite)', () => {
    const ajout = instructions().find((i) => /ADD COLUMN/.test(i))!
    expect(ajout).toBe('ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_avis_vu_le" timestamp with time zone;')
    expect(ajout).not.toMatch(/NOT NULL|DEFAULT|GENERATED/)
    expect(instructions().filter((i) => /ALTER TABLE/.test(i))).toHaveLength(1)
  })

  it('should document the column', () => {
    expect(sansCommentaires(up)).toMatch(/COMMENT ON COLUMN "vitrines"\."explorer_avis_vu_le" IS '[^;]*Explorer[^;]*';/)
  })

  it('should never DROP, DELETE, TRUNCATE or create anything else in the up (only the documented rollback does)', () => {
    const corps = sansCommentaires(up)
    expect(corps).not.toMatch(/\b(DROP|DELETE|TRUNCATE)\b/i)
    expect(corps).not.toMatch(/\b(CREATE|INSERT)\b/i)
    expect(corps).not.toMatch(/\bALTER TABLE (?!"vitrines" ADD COLUMN IF NOT EXISTS)/)
    // Les mots de rollback ne sont QUE dans des lignes de commentaire.
    const rollbackNonCommente = rollback.split('\n').filter((l) => /\b(DROP|DELETE)\b/.test(l) && !l.startsWith('--'))
    expect(rollbackNonCommente).toEqual([])
  })

  it('should never read or write the Explorer opening, choice, notice and exclusion dates (no automatic opening)', () => {
    const corps = sansCommentaires(up)
    for (const colonne of ['explorer_ouvert_le', 'explorer_choisi_le', 'explorer_prevenu_le', 'explorer_exclu_le', 'explorer_exclusion_motif']) {
      expect(corps, colonne).not.toContain(colonne)
    }
    // Seules colonnes écrites : le rattachement (SET) et la nouvelle date.
    const ecrites = [...corps.matchAll(/\bSET "([a-z_]+)"/g)].map((m) => m[1])
    expect(ecrites.sort()).toEqual(['explorer_metier_id', 'explorer_ville_id'])
    expect(corps).not.toMatch(/\bupdated_at\b/)
  })

  it('should backfill ONLY the vitrines without attachment (IS NULL guard on each UPDATE), never an explicit choice', () => {
    const maj = retroRemplissage(up)
    expect(maj).toHaveLength(2)
    expect(maj[0]).toMatch(/WHERE v\."explorer_metier_id" IS NULL AND /)
    expect(maj[1]).toMatch(/WHERE v\."explorer_ville_id" IS NULL AND /)
    for (const m of maj) expect(m).not.toMatch(/\bOR\b/)
  })

  it('should reuse EXACTLY the backfill queries and the normalisation of 0039 (same statements, same text)', () => {
    expect(retroRemplissage(up)).toEqual(retroRemplissage(sql0039))
    expect(retroRemplissage(up)[0]).toMatch(/c\."niveau" = 3 AND c\."actif"/)
    expect(retroRemplissage(up)[0]).toMatch(/ORDER BY "terme", "priorite", "id"/)
    expect(retroRemplissage(up)[1]).toMatch(/v\."pays" = x\."pays_code"/)
  })
})

describe('migration 0040 : ROLLBACK documenté', () => {
  it('should document a transactional rollback: drop of the column and removal of the drizzle journal row', () => {
    expect(indiceRollback).toBeGreaterThan(-1)
    expect(rollback).toMatch(/^-- BEGIN;$/m)
    expect(rollback).toMatch(/^-- ALTER TABLE vitrines DROP COLUMN IF EXISTS explorer_avis_vu_le;$/m)
    expect(rollback).toMatch(/^-- COMMIT;$/m)
    expect(rollback).toMatch(new RegExp(`DELETE FROM drizzle\\.__drizzle_migrations WHERE created_at = ${journal[40]!.when};`))
  })

  it('should state the loss and that the backfill is not undone', () => {
    expect(rollback).toMatch(/PERTE/)
    expect(rollback).toMatch(/n'est PAS annulé/)
  })
})
