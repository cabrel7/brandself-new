import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXPLORER_BESOINS, EXPLORER_BESOINS_DOSSIER_VISUELS, EXPLORER_SELECTIONS } from '../../shared/explorer-besoins'
import { EXPLORER_SLUG_FORMAT } from '../../shared/explorer'

// Taxonomie réelle : lue dans les migrations (source de vérité), jamais recopiée dans le test.
interface Categorie { slug: string, niveau: number, parent: string | null }
const LIGNE = /\('(cat-[a-z0-9-]+)',(NULL|'cat-[a-z0-9-]+'),([123]),(?:NULL|[123]),'([a-z0-9-]+)','[^']+',\d+\)/g
function lireTaxonomie(): Map<string, Categorie> {
  const dossier = join(process.cwd(), 'server/db/migrations')
  const parId = new Map<string, { slug: string, niveau: number, parentId: string | null }>()
  for (const fichier of readdirSync(dossier).filter((f) => f.endsWith('.sql'))) {
    for (const m of readFileSync(join(dossier, fichier), 'utf8').matchAll(LIGNE)) {
      parId.set(m[1]!, { slug: m[4]!, niveau: Number(m[3]), parentId: m[2] === 'NULL' ? null : m[2]!.slice(1, -1) })
    }
  }
  return new Map([...parId.values()].map((c) => [c.slug, { slug: c.slug, niveau: c.niveau, parent: c.parentId === null ? null : (parId.get(c.parentId)?.slug ?? null) }]))
}
const TAXONOMIE = lireTaxonomie()

function ancetres(slug: string): string[] {
  const resultat: string[] = []
  for (let parent = TAXONOMIE.get(slug)?.parent; parent != null; parent = TAXONOMIE.get(parent)?.parent) resultat.push(parent)
  return resultat
}

describe('configuration éditoriale d’Explorer (besoins, sélections)', () => {
  it('should read a real taxonomy', () => {
    expect(TAXONOMIE.size).toBeGreaterThan(60)
  })

  it('should define the 9 besoins with unique, well-formed slugs, a Phosphor icon and an existing visual', () => {
    expect(EXPLORER_BESOINS).toHaveLength(9)
    expect(new Set(EXPLORER_BESOINS.map((b) => b.slug)).size).toBe(9)
    for (const b of EXPLORER_BESOINS) {
      expect(b.slug).toMatch(EXPLORER_SLUG_FORMAT)
      expect(b.icone).toMatch(/^ph:[a-z0-9-]+$/)
      expect(b.libelle.length).toBeGreaterThan(5)
      expect(b.description.length).toBeGreaterThan(10)
      expect(existsSync(join(process.cwd(), 'public', EXPLORER_BESOINS_DOSSIER_VISUELS, `${b.visuel}.webp`)), `visuel ${b.visuel}`).toBe(true)
    }
  })

  it('should only reference slugs of the real taxonomy, without overlap inside a besoin (their counts add up)', () => {
    for (const b of EXPLORER_BESOINS) {
      expect(b.categories.length, b.slug).toBeGreaterThan(0)
      for (const slug of b.categories) expect(TAXONOMIE.has(slug), `${b.slug} : ${slug}`).toBe(true)
      for (const slug of b.categories) expect(ancetres(slug).filter((a) => b.categories.includes(a)), `${b.slug} : ${slug}`).toEqual([])
      expect(new Set(b.categories).size).toBe(b.categories.length)
      if (b.domaineSlug !== null) {
        expect(TAXONOMIE.get(b.domaineSlug)?.niveau, b.slug).toBe(1)
        // La tuile mène à ce domaine : tout ce qu'elle compte doit s'y trouver.
        for (const slug of b.categories) expect([slug, ...ancetres(slug)], `${b.slug} : ${slug}`).toContain(b.domaineSlug)
      }
    }
  })

  it('should define selections made of distinct, real métiers (level 3)', () => {
    expect(EXPLORER_SELECTIONS).toHaveLength(4)
    expect(new Set(EXPLORER_SELECTIONS.map((s) => s.slug)).size).toBe(4)
    for (const s of EXPLORER_SELECTIONS) {
      expect(s.slug).toMatch(EXPLORER_SLUG_FORMAT)
      expect(s.metiers.length).toBeGreaterThanOrEqual(2)
      expect(new Set(s.metiers).size).toBe(s.metiers.length)
      for (const slug of s.metiers) expect(TAXONOMIE.get(slug)?.niveau, `${s.slug} : ${slug}`).toBe(3)
    }
  })
})
