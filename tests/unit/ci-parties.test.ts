import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Les parties de tests et d'e2e sont des listes écrites à la main dans ci.yml : en retirer une (« 3/3 », « 6/6 ») supprimerait
// des tests EN SILENCE, CI verte. On exige des listes complètes, et des jobs qui se lancent tant que `changes` ne dit pas `false`.

const RACINE = path.resolve(import.meta.dirname, '../..')
const ci = readFileSync(path.join(RACINE, '.github/workflows/ci.yml'), 'utf-8')

/** Chaque liste `shard: ['1/3', ...]` du workflow, dans l'ordre d'apparition. */
function listesDeParties(): string[][] {
  return [...ci.matchAll(/shard: \[([^\]]+)\]/g)].map(([, contenu]) =>
    (contenu ?? '').split(',').map(element => element.trim().replace(/^'|'$/g, '')),
  )
}

describe('CI : les parties de tests ne perdent aucun test', () => {
  it('should declare exactly two shard lists (unit/integration tests and e2e)', () => {
    expect(listesDeParties()).toHaveLength(2)
  })

  it('should list every part from 1/N to N/N, with no gap and no duplicate', () => {
    for (const liste of listesDeParties()) {
      const total = liste.length
      expect(total).toBeGreaterThan(1)
      expect(liste).toEqual(Array.from({ length: total }, (_, index) => `${index + 1}/${total}`))
    }
  })

  it('should pass the matrix part to both runners, so that no part is declared but never run', () => {
    expect(ci).toContain('pnpm test --shard=${{ matrix.shard }}')
    expect(ci).toContain('pnpm e2e --shard=${{ matrix.shard }}')
  })

  it('should run every heavy job unless the changes job explicitly says false (an empty output must run everything)', () => {
    const conditions = ci.match(/if: needs\.changes\.outputs\.code != 'false'/g) ?? []

    // verification (tests), statique, e2e et seo-perf (dont la condition d'origine est conservée en plus).
    expect(conditions.length).toBeGreaterThanOrEqual(4)
    expect(ci).not.toMatch(/needs\.changes\.outputs\.code == 'true'/)
  })

  it('should never accept a markdown file in a sub-folder as documentation-only (case * crosses slashes)', () => {
    const casDocumentation = /case "\$fichier" in\n([\s\S]*?)esac/.exec(ci)?.[1] ?? ''
    const motifs = casDocumentation.split('\n').map(ligne => ligne.trim()).filter(Boolean)
    const indexSousDossier = motifs.findIndex(ligne => ligne.startsWith('*/*)'))
    const indexMarkdown = motifs.findIndex(ligne => ligne.startsWith('*.md)'))

    expect(indexSousDossier).toBeGreaterThanOrEqual(0)
    expect(indexMarkdown).toBeGreaterThan(indexSousDossier)
  })
})
