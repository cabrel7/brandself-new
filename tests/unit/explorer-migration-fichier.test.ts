import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  EXPLORER_SLUG_FORMAT,
  EXPLORER_SLUG_LONGUEUR_MAX,
  EXPLORER_SOURCE_VISITE,
  EXPLORER_TYPES_EMAIL,
  normaliserTerme,
} from '../../shared/explorer'
import { METIERS_SUGGERES } from '../../shared/onboarding'

// Explorer v1 : migration 0039, lue comme TEXTE (aucune base). L'exécution réelle (contraintes refusées, seed, rétro-remplissage,
// rejeu, retour arrière puis remontée) est prouvée par tests/integration/explorer-schema-*.test.ts.

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, '../../server/db/migrations')
const SCHEMA = path.resolve(import.meta.dirname, '../../shared/db/schema.ts')
const TAG = '0039_explorer_v1_annuaire'
const MARQUEUR = '--> statement-breakpoint'

const sqlComplet = readFileSync(path.join(MIGRATIONS_DIR, `${TAG}.sql`), 'utf-8')
const indiceRollback = sqlComplet.indexOf('-- ROLLBACK')
const up = sqlComplet.slice(0, indiceRollback)
const rollback = sqlComplet.slice(indiceRollback)
const schema = readFileSync(SCHEMA, 'utf-8')

interface EntreeJournal { idx: number, tag: string, when: number, breakpoints: boolean }
const journal = (JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, 'meta/_journal.json'), 'utf-8')) as { entries: EntreeJournal[] }).entries

/** Instructions du « up » telles que drizzle-kit migrate les découpe (marqueurs), sans commentaires de ligne. */
function instructions(): string[] {
  return up
    .split(MARQUEUR)
    .map((morceau) => morceau.split('\n').filter((ligne) => !ligne.trimStart().startsWith('--')).join('\n').trim())
    .filter((i) => i !== '')
}

function sansCommentaires(texte: string): string {
  return texte.split('\n').filter((ligne) => !ligne.trimStart().startsWith('--')).join('\n')
}

/** Contenu du VALUES d'un INSERT, entre le nom de la table et le ON CONFLICT qui le ferme. */
function valeursDe(table: string): string {
  const debut = up.indexOf(`INSERT INTO "${table}"`)
  expect(debut, `INSERT INTO ${table}`).toBeGreaterThan(-1)
  const fin = up.indexOf('ON CONFLICT DO NOTHING', debut)
  return up.slice(debut, fin)
}

function depuisSql(valeur: string): string {
  return valeur.replaceAll("''", "'")
}

const LIGNE_CATEGORIE = /^\s*\('(cat-[^']+)',(NULL|'[^']+'),([123]),(NULL|[12]),'([^']+)','((?:[^']|'')+)',(\d+)\)/gm
const LIGNE_SYNONYME = /^\s*\('(syn-[0-9a-f]{10})','(cat-[^']+)','((?:[^']|'')+)'\)/gm
const LIGNE_VILLE = /^\s*\('(ville-[a-z]{2}-[^']+)','([A-Z]{2})','([^']+)','((?:[^']|'')+)'\)/gm
const LIGNE_VARIANTE = /^\s*\('(var-[a-z]{2}-[^']+)','(ville-[^']+)','([A-Z]{2})','((?:[^']|'')+)'\)/gm

interface Categorie { id: string, parent: string | null, niveau: number, parentNiveau: number | null, slug: string, libelle: string, ordre: number }
// Trois INSERT « explorer_categories » (niveaux 1, 2 puis 3) : on lit les trois blocs, dans l'ordre du fichier.
function toutesCategories(): Categorie[] {
  const blocs = [...up.matchAll(/INSERT INTO "explorer_categories"[\s\S]*?ON CONFLICT DO NOTHING/g)].map((m) => m[0])
  expect(blocs).toHaveLength(3)
  return blocs.flatMap((bloc) => [...bloc.matchAll(LIGNE_CATEGORIE)].map((m) => ({
    id: m[1]!,
    parent: m[2] === 'NULL' ? null : m[2]!.slice(1, -1),
    niveau: Number(m[3]),
    parentNiveau: m[4] === 'NULL' ? null : Number(m[4]),
    slug: m[5]!,
    libelle: depuisSql(m[6]!),
    ordre: Number(m[7]),
  })))
}

const DOMAINES_ATTENDUS = [
  'Santé', 'Bien-être et beauté', 'Droit et justice', 'Finance et comptabilité', 'Conseil et management',
  'Coaching et développement personnel', 'Formation et enseignement', 'Technologie et numérique',
  'Création, design et communication', 'Photo, vidéo et événementiel', 'Bâtiment, architecture et immobilier',
  'Artisanat et services à domicile', 'Mode et couture',
]
const VILLES_ATTENDUES: Record<string, string[]> = {
  CM: ['Douala', 'Yaoundé', 'Bafoussam', 'Bamenda', 'Garoua', 'Maroua', 'Ngaoundéré', 'Bertoua', 'Ebolowa', 'Buea', 'Limbé', 'Kribi', 'Kumba', 'Dschang', 'Edéa'],
  CI: ['Abidjan', 'Bouaké', 'Yamoussoukro', 'San-Pédro', 'Daloa', 'Korhogo', 'Man'],
  SN: ['Dakar', 'Thiès', 'Saint-Louis', 'Touba', 'Kaolack', 'Ziguinchor', 'Mbour'],
  GA: ['Libreville', 'Port-Gentil', 'Franceville', 'Oyem'],
  CG: ['Brazzaville', 'Pointe-Noire', 'Dolisie'],
  BJ: ['Cotonou', 'Porto-Novo', 'Parakou', 'Abomey-Calavi'],
}

describe('migration 0039 : fichiers et journal drizzle', () => {
  it('should exist once with its snapshot, registered right after 0038 with a later date', () => {
    expect(readdirSync(MIGRATIONS_DIR).filter((f) => f.startsWith('0039_'))).toEqual([`${TAG}.sql`])
    expect(existsSync(path.join(MIGRATIONS_DIR, 'meta/0039_snapshot.json'))).toBe(true)
    expect(journal.map((e) => e.idx)).toEqual(journal.map((_, i) => i))
    expect(journal[38]).toMatchObject({ idx: 38, tag: '0038_s17_purge_jetons_google' })
    expect(journal[39]).toMatchObject({ idx: 39, tag: TAG, breakpoints: true })
    expect(journal[39]!.when).toBeGreaterThan(journal[38]!.when)
    for (const entree of journal) expect(existsSync(path.join(MIGRATIONS_DIR, `${entree.tag}.sql`)), entree.tag).toBe(true)
  })

  it('should chain its snapshot to the one of 0038 and add exactly the four catalogue tables', () => {
    interface Snapshot { id: string, prevId: string, tables: Record<string, unknown> }
    const lire = (nom: string) => JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, `meta/${nom}`), 'utf-8')) as Snapshot
    const precedent = lire('0038_snapshot.json')
    const courant = lire('0039_snapshot.json')
    const nouvelles = Object.keys(courant.tables).filter((t) => !(t in precedent.tables)).sort()

    expect(courant.prevId).toBe(precedent.id)
    expect(nouvelles).toEqual([
      'public.explorer_categories', 'public.explorer_synonymes', 'public.explorer_villes', 'public.explorer_villes_variantes',
    ])
    expect(Object.keys(precedent.tables).filter((t) => !(t in courant.tables))).toEqual([])
  })
})

describe('migration 0039 : forme du up (idempotente, sans verrou inutile)', () => {
  it('should pre-check the reserved username `explorer` FIRST, with a clear message', () => {
    const premiere = instructions()[0]!
    expect(premiere).toMatch(/SELECT 1 FROM "vitrines" WHERE "username" = 'explorer'/)
    expect(premiere).toMatch(/RAISE EXCEPTION 'migration 0039 refusee : une vitrine utilise deja le username reserve "explorer"/)
  })

  it('should create the extensions and an IMMUTABLE f_unaccent BEFORE any generated column uses it', () => {
    expect(up).toMatch(/CREATE EXTENSION IF NOT EXISTS pg_trgm;/)
    expect(up).toMatch(/CREATE EXTENSION IF NOT EXISTS unaccent;/)
    expect(up).toMatch(/CREATE OR REPLACE FUNCTION f_unaccent\(text\) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT/)
    expect(up.indexOf('CREATE OR REPLACE FUNCTION f_unaccent')).toBeLessThan(up.indexOf('CREATE TABLE IF NOT EXISTS "explorer_synonymes"'))
    expect(up.indexOf('CREATE OR REPLACE FUNCTION f_unaccent')).toBeLessThan(up.indexOf('"explorer_texte" text GENERATED ALWAYS AS'))
  })

  it('should never create or drop anything bare: IF NOT EXISTS / IF EXISTS everywhere, NOT VALID always followed by a VALIDATE', () => {
    // Le bloc DO d'ouverture des pays est la seule exception : son ADD COLUMN est gardé par information_schema (voir le test suivant).
    const corps = sansCommentaires(up).replace(/DO \$\$ BEGIN\s+IF NOT EXISTS \(SELECT 1 FROM information_schema\.columns[\s\S]*?END IF;\s+END \$\$;/, '')
    expect(corps).not.toMatch(/CREATE TABLE (?!IF NOT EXISTS)/)
    expect(corps).not.toMatch(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/)
    expect(corps).not.toMatch(/ADD COLUMN (?!IF NOT EXISTS)/)
    for (const suppression of corps.matchAll(/DROP (CONSTRAINT|TRIGGER) [^;]*/g)) expect(suppression[0], suppression[0]).toMatch(/IF EXISTS/)
    expect(corps.match(/NOT VALID/g)?.length).toBe(corps.match(/VALIDATE CONSTRAINT/g)?.length)
    // CONCURRENTLY est impossible dans la transaction de drizzle-kit migrate.
    expect(corps).not.toMatch(/CONCURRENTLY/)
    // Aucune concaténation dynamique.
    expect(corps).not.toMatch(/\bEXECUTE\b(?! FUNCTION)/)
  })

  it('should open the six countries ONLY when the column is added, and no other country', () => {
    const bloc = up.match(/IF NOT EXISTS \(SELECT 1 FROM information_schema\.columns[\s\S]*?END IF;/)?.[0] ?? ''
    expect(bloc).toMatch(/ADD COLUMN "explorer_ouvert" boolean DEFAULT false NOT NULL/)
    const codes = [...(bloc.match(/"code" IN \(([^)]*)\)/)?.[1] ?? '').matchAll(/'([A-Z]{2})'/g)].map((m) => m[1])
    expect(codes.sort()).toEqual(Object.keys(VILLES_ATTENDUES).sort())
  })

  it('should guard every data insert with ON CONFLICT DO NOTHING', () => {
    const inserts = sansCommentaires(up).match(/INSERT INTO "explorer_\w+"/g) ?? []
    // Trois niveaux de catégories, puis synonymes, villes, variantes.
    expect(inserts).toHaveLength(6)
    expect(sansCommentaires(up).match(/ON CONFLICT DO NOTHING/g)?.length).toBe(6)
  })
})

describe('migration 0039 : correspondance avec shared/db/schema.ts', () => {
  const nomsDuSchema = [...schema.matchAll(/(?:check|index|unique|uniqueIndex)\(\s*'((?:explorer_|vitrines_explorer_)[a-z_]+)'/g)].map((m) => m[1]!)
    .concat([...schema.matchAll(/name: '(explorer_[a-z_]+)'/g)].map((m) => m[1]!))

  it('should create every explorer constraint and index named in the schema', () => {
    expect(nomsDuSchema.length).toBeGreaterThanOrEqual(25)
    for (const nom of nomsDuSchema) expect(up, nom).toContain(`"${nom}"`)
  })

  it('should list in the migration, the schema and the shared contract the same three e-mail types', () => {
    for (const type of EXPLORER_TYPES_EMAIL) {
      expect(up, type).toContain(`'${type}'`)
      expect(schema, type).toContain(`'${type}'`)
      expect(rollback.match(new RegExp(`'${type}'`, 'g'))?.length, `${type} dans le rollback (une seule fois : la suppression des lignes)`).toBe(1)
    }
    expect(EXPLORER_TYPES_EMAIL).toEqual(['utilisateur_explorer_prevenance', 'utilisateur_explorer_exclue', 'utilisateur_explorer_retablie'])
  })

  it('should add the source `explorer` to both source CHECK lists (19 sources) and remove it in the rollback', () => {
    const listes = [...up.matchAll(/"(?:sjs_source_check|vues_source_check)" CHECK \([^)]*IN \(([^)]*)\)/g)].map((m) => m[1]!)
    expect(listes).toHaveLength(2)
    for (const liste of listes) {
      expect(liste.match(/'/g)!.length / 2).toBe(19)
      expect(liste).toContain(`'${EXPLORER_SOURCE_VISITE}'`)
    }
    const listesRollback = [...rollback.matchAll(/CONSTRAINT (?:sjs_source_check|vues_source_check) CHECK \(source IN \(([^)]*)\)/g)].map((m) => m[1]!)
    expect(listesRollback).toHaveLength(2)
    for (const liste of listesRollback) expect(liste).not.toContain('explorer')
  })
})

describe('migration 0039 : données de production', () => {
  it('should seed the 13 domains, in this order, parents before children', () => {
    const toutes = toutesCategories()
    const domaines = toutes.filter((c) => c.niveau === 1)

    expect(domaines.map((c) => c.libelle)).toEqual(DOMAINES_ATTENDUS)
    expect(domaines.every((c) => c.parent === null && c.parentNiveau === null)).toBe(true)
    // L'ordre du fichier (domaines, puis catégories, puis métiers) respecte la clé étrangère composite.
    expect(toutes.map((c) => c.niveau)).toEqual([...toutes.map((c) => c.niveau)].sort())
  })

  it('should link every category to a parent of the level just above, with unique slugs in the right format', () => {
    const toutes = toutesCategories()
    const parId = new Map(toutes.map((c) => [c.id, c]))

    expect(toutes.length).toBeGreaterThan(60)
    expect(new Set(toutes.map((c) => c.slug)).size).toBe(toutes.length)
    expect(new Set(toutes.map((c) => c.id)).size).toBe(toutes.length)
    for (const c of toutes) {
      expect(c.id, c.id).toBe(`cat-${c.slug}`)
      expect(c.slug, c.slug).toMatch(EXPLORER_SLUG_FORMAT)
      expect(c.slug.length).toBeLessThanOrEqual(EXPLORER_SLUG_LONGUEUR_MAX)
      expect(c.libelle.trim().length, c.libelle).toBeGreaterThanOrEqual(2)
      expect(c.libelle.length, c.libelle).toBeLessThanOrEqual(80)
      if (c.niveau > 1) {
        const parent = parId.get(c.parent!)
        expect(parent, `${c.id} -> ${c.parent}`).toBeDefined()
        expect(parent!.niveau, c.id).toBe(c.niveau - 1)
        expect(c.parentNiveau, c.id).toBe(c.niveau - 1)
      }
    }
  })

  it('should give every domain at least one category and one métier (no empty page), and every category at least one métier', () => {
    const toutes = toutesCategories()
    for (const domaine of toutes.filter((c) => c.niveau === 1)) {
      const cats = toutes.filter((c) => c.parent === domaine.id)
      expect(cats.length, domaine.libelle).toBeGreaterThanOrEqual(1)
      for (const cat of cats) expect(toutes.filter((c) => c.parent === cat.id).length, cat.libelle).toBeGreaterThanOrEqual(1)
    }
  })

  it('should seed as level-3 métiers EVERY entry of METIERS_SUGGERES (same wording)', () => {
    const metiers = toutesCategories().filter((c) => c.niveau === 3).map((c) => c.libelle)
    for (const suggere of METIERS_SUGGERES) expect(metiers, suggere).toContain(suggere)
  })

  it('should seed synonyms that are unique once normalised, distinct from every label, on existing categories', () => {
    const toutes = toutesCategories()
    const ids = new Set(toutes.map((c) => c.id))
    const synonymes = [...valeursDe('explorer_synonymes').matchAll(LIGNE_SYNONYME)].map((m) => ({ id: m[1]!, categorie: m[2]!, terme: depuisSql(m[3]!) }))
    const normalises = synonymes.map((s) => normaliserTerme(s.terme))
    const libelles = new Set(toutes.map((c) => normaliserTerme(c.libelle)))

    expect(synonymes.length).toBeGreaterThan(150)
    expect(new Set(synonymes.map((s) => s.id)).size).toBe(synonymes.length)
    expect(new Set(normalises).size).toBe(normalises.length)
    for (const s of synonymes) {
      expect(ids.has(s.categorie), `${s.terme} -> ${s.categorie}`).toBe(true)
      expect(libelles.has(normaliserTerme(s.terme)), `« ${s.terme} » est aussi un libellé`).toBe(false)
      expect(s.terme.trim().length, s.terme).toBeGreaterThanOrEqual(2)
      expect(s.terme.length, s.terme).toBeLessThanOrEqual(80)
    }
    // Chaque métier a au moins un synonyme (sinon la recherche ne trouve que son libellé exact).
    for (const metier of toutes.filter((c) => c.niveau === 3)) {
      expect(synonymes.some((s) => s.categorie === metier.id), metier.libelle).toBe(true)
    }
  })

  it('should seed exactly the requested cities of the six countries, each with a variant for its own name', () => {
    const villes = [...valeursDe('explorer_villes').matchAll(LIGNE_VILLE)].map((m) => ({ id: m[1]!, pays: m[2]!, slug: m[3]!, libelle: depuisSql(m[4]!) }))
    const variantes = [...valeursDe('explorer_villes_variantes').matchAll(LIGNE_VARIANTE)].map((m) => ({ id: m[1]!, ville: m[2]!, pays: m[3]!, terme: depuisSql(m[4]!) }))

    for (const [pays, attendues] of Object.entries(VILLES_ATTENDUES)) {
      expect(villes.filter((v) => v.pays === pays).map((v) => v.libelle), pays).toEqual(attendues)
    }
    expect(villes).toHaveLength(Object.values(VILLES_ATTENDUES).flat().length)
    for (const v of villes) {
      expect(v.slug, v.id).toMatch(EXPLORER_SLUG_FORMAT)
      expect(v.id).toBe(`ville-${v.pays.toLowerCase()}-${v.slug}`)
      expect(variantes.some((x) => x.ville === v.id && x.pays === v.pays && normaliserTerme(x.terme) === normaliserTerme(v.libelle)), v.id).toBe(true)
    }
    // Un identifiant en double serait perdu en silence par ON CONFLICT DO NOTHING (« Port-Gentil » et « Port Gentil » : deux écritures, deux identifiants).
    expect(new Set(variantes.map((x) => x.id)).size).toBe(variantes.length)
    expect(new Set(villes.map((v) => v.id)).size).toBe(villes.length)
    expect(variantes).toHaveLength(51)
    const cles = variantes.map((x) => `${x.pays}|${normaliserTerme(x.terme)}`)
    expect(new Set(cles).size).toBe(cles.length)
    expect(new Set(villes.map((v) => `${v.pays}|${v.slug}`)).size).toBe(villes.length)
  })
})

describe('migration 0039 : retour arrière documenté', () => {
  it('should contain a BEGIN/COMMIT rollback block, one statement per line, with its guard first and the journal row last', () => {
    const lignes = rollback.split('\n')
    const debut = lignes.findIndex((l) => l.trim() === '-- BEGIN;')
    const fin = lignes.findIndex((l) => l.trim() === '-- COMMIT;')
    const corps = lignes.slice(debut + 1, fin).map((l) => l.replace(/^--\s?/, '').trim()).filter((l) => l !== '')

    expect(debut).toBeGreaterThan(-1)
    expect(fin).toBeGreaterThan(debut)
    expect(corps[0]).toMatch(/^DO \$\$ BEGIN IF EXISTS \(SELECT 1 FROM vitrines WHERE explorer_ouvert_le IS NOT NULL/)
    expect(corps[0]).toMatch(/RAISE EXCEPTION 'rollback 0039 refuse/)
    expect(corps.at(-1)).toBe(`DELETE FROM drizzle.__drizzle_migrations WHERE created_at = ${journal[39]!.when}; -- when de l'idx 39 de meta/_journal.json`)
    expect(rollback).toContain(`soit ${journal[39]!.when}`)
    // Ordre : colonnes de vitrines avant les tables de catalogue ; f_unaccent après les colonnes générées qui l'utilisent.
    const position = (extrait: string) => corps.findIndex((l) => l.includes(extrait))
    expect(position('DROP COLUMN IF EXISTS explorer_texte')).toBeLessThan(position('DROP TABLE IF EXISTS explorer_categories'))
    expect(position('DROP TABLE IF EXISTS explorer_villes_variantes')).toBeLessThan(position('DROP TABLE IF EXISTS explorer_villes;'))
    expect(position('DROP TABLE IF EXISTS explorer_categories')).toBeLessThan(position('DROP FUNCTION IF EXISTS f_unaccent'))
    expect(position('DELETE FROM emails_transactionnels')).toBeLessThan(position('ADD CONSTRAINT emails_transactionnels_type_check'))
  })
})
