import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { eq, inArray, sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { sqlVitrineExplorable } from '../../server/services/explorer/visibilite'
import { vitrines } from '../../shared/db/schema'
import { installerIdentiteDeTest, retirerIdentiteDeTest } from './support/acces-comptes'
import { insertMediaRow } from './support/fabriques'
import { appelerStudio } from './explorer-studio-support'

// Explorer, studio : les comptes de démonstration (`dr-cabrel` et ses deux variantes) ne doivent JAMAIS apparaître dans Explorer, même quand
// Explorer s'ouvre par défaut aux vitrines complètes : le seed leur pose une exclusion « Vitrine de démonstration » que le propriétaire ne peut pas lever.
// Le seed est lancé directement par tsx (comme tests/integration/explorer-schema-seed.test.ts) sur la base du worker.

const RACINE = path.resolve(import.meta.dirname, '../..')
const MOTIF_DEMO = 'Vitrine de démonstration'
const DEMOS = [
  { vitrineId: 'seed-vitrine-dr-cabrel', userId: 'seed-dr-cabrel' },
  { vitrineId: 'seed-vitrine-dr-cabrel-payant', userId: 'seed-dr-cabrel-payant' },
  { vitrineId: 'seed-vitrine-dr-cabrel-grace', userId: 'seed-dr-cabrel-grace' },
]
const IDS = DEMOS.map((d) => d.vitrineId)

beforeAll(installerIdentiteDeTest)
afterAll(retirerIdentiteDeTest)

function lancerSeed(): void {
  execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server/db/seed.ts'], {
    cwd: RACINE,
    env: { ...process.env },
    stdio: 'pipe',
    encoding: 'utf8',
    timeout: 180_000,
  })
}

async function lireExclusions() {
  return db
    .select({ id: vitrines.id, excluLe: vitrines.explorerExcluLe, motif: vitrines.explorerExclusionMotif })
    .from(vitrines)
    .where(inArray(vitrines.id, IDS))
    .orderBy(vitrines.id)
}

async function visibles(): Promise<string[]> {
  const lignes = await db.select({ id: vitrines.id }).from(vitrines).where(sql`${inArray(vitrines.id, IDS)} AND ${sqlVitrineExplorable(new Date())}`)
  return lignes.map((l) => l.id).sort()
}

describe('seed de développement : les vitrines de démonstration sont exclues d’Explorer', () => {
  it('should set the exclusion « Vitrine de démonstration » on dr-cabrel and its two variants, idempotently (I20)', async () => {
    lancerSeed()
    const premiere = await lireExclusions()
    lancerSeed()
    const seconde = await lireExclusions()

    expect(premiere.map((l) => l.id)).toEqual([...IDS].sort())
    for (const ligne of premiere) expect(ligne, ligne.id).toMatchObject({ motif: MOTIF_DEMO, excluLe: expect.any(Date) })
    expect(seconde.map((l) => [l.id, l.motif])).toEqual(premiere.map((l) => [l.id, l.motif]))
    for (const ligne of seconde) expect(ligne.excluLe, ligne.id).toBeInstanceOf(Date)
  }, 240_000)

  it('should keep the demo vitrines out of Explorer even when they are complete and open (photo, opening date), and let them in if the exclusion were lifted (I20)', async () => {
    lancerSeed()
    // Rendues COMPLÈTES et ouvertes, comme le serait une vitrine réelle : seule l'exclusion les tient hors d'Explorer.
    for (const demo of DEMOS) {
      const media = await insertMediaRow(demo.userId)
      await db.update(vitrines).set({ photoMediaId: media.id, explorerOuvertLe: new Date(Date.now() - 3_600_000) }).where(eq(vitrines.id, demo.vitrineId))
    }

    expect(await visibles()).toEqual([])

    // Contrôle : sans l'exclusion, les mêmes vitrines seraient visibles (preuve que l'exclusion est le SEUL obstacle).
    await db.update(vitrines).set({ explorerExcluLe: null, explorerExclusionMotif: null }).where(inArray(vitrines.id, IDS))
    expect(await visibles()).toEqual([...IDS].sort())
  }, 240_000)

  it('should not let the owner of a demo vitrine lift the exclusion from the studio: PUT {actif:true} answers 409 with the reason (I20, I8)', async () => {
    lancerSeed()
    await db.update(vitrines).set({ explorerOuvertLe: null }).where(eq(vitrines.id, DEMOS[0]!.vitrineId))
    const identite = { user: { id: DEMOS[0]!.userId }, session: { id: 'session-seed-demo' } }

    const reponse = await appelerStudio(identite, 'PUT', 'explorer', { corps: { actif: true } })

    expect(reponse.status).toBe(409)
    expect(reponse.code).toBe('EXPLORER_EXCLUE')
    expect(reponse.data).toMatchObject({ motif: MOTIF_DEMO })
    const [ligne] = await db.select({ ouvert: vitrines.explorerOuvertLe, choisi: vitrines.explorerChoisiLe, motif: vitrines.explorerExclusionMotif }).from(vitrines).where(eq(vitrines.id, DEMOS[0]!.vitrineId))
    expect(ligne).toEqual({ ouvert: null, choisi: null, motif: MOTIF_DEMO })
  }, 240_000)
})
