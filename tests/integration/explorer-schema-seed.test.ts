import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'

// Explorer v1 : le seed de DÉVELOPPEMENT (`pnpm db:seed`, server/db/seed.ts) ne crée AUCUN catalogue (taxonomie, villes : ils
// viennent de la migration 0039, donnée de production) ; il rattache seulement la vitrine de démonstration `dr-cabrel` (et ses deux
// variantes) au métier « Cardiologue » et à la ville « Douala », sans l'ouvrir à Explorer (s'ouvrir est un choix du professionnel).
// Le seed est lancé directement par tsx (et non par `pnpm db:seed`, qui lit un fichier `.env` absent de la CI) sur la base du worker.

const RACINE = path.resolve(import.meta.dirname, '../..')
const ID_VITRINES = ['seed-vitrine-dr-cabrel', 'seed-vitrine-dr-cabrel-payant', 'seed-vitrine-dr-cabrel-grace']

function lancerSeed(): void {
  execFileSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'server/db/seed.ts'], {
    cwd: RACINE,
    env: { ...process.env },
    stdio: 'pipe',
    encoding: 'utf8',
    timeout: 180_000,
  })
}

async function lire() {
  const r = await db.execute<{ id: string, explorer_metier_id: string | null, explorer_ville_id: string | null, explorer_ouvert_le: Date | null, explorer_choisi_le: Date | null }>(sql`
    SELECT id, explorer_metier_id, explorer_ville_id, explorer_ouvert_le, explorer_choisi_le FROM vitrines WHERE id IN (${sql.join(ID_VITRINES.map((i) => sql`${i}`), sql`, `)}) ORDER BY id`)
  return r.rows
}

describe('seed de développement et Explorer', () => {
  it('should attach the demo vitrines to the seeded métier and city, leave them closed, and be idempotent', async () => {
    const catalogues = async () => (await db.execute<{ n: number }>(sql`SELECT (SELECT count(*) FROM explorer_categories)::int + (SELECT count(*) FROM explorer_villes)::int AS n`)).rows[0]!.n

    const avant = await catalogues()
    lancerSeed()
    const premiere = await lire()
    lancerSeed()
    const seconde = await lire()

    expect(premiere.map((v) => v.id)).toEqual([...ID_VITRINES].sort())
    for (const vitrine of premiere) {
      expect(vitrine, vitrine.id).toMatchObject({ explorer_metier_id: 'cat-cardiologue', explorer_ville_id: 'ville-cm-douala', explorer_ouvert_le: null, explorer_choisi_le: null })
    }
    expect(seconde).toEqual(premiere)
    // Le seed ne crée ni ne modifie un catalogue : ils viennent de la migration.
    expect(await catalogues()).toBe(avant)
  }, 240_000)
})
