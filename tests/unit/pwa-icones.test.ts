import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

// Icônes du manifeste : `any` et `maskable` séparées. Une icône maskable doit couvrir tout le carré (aucun coin
// transparent), sinon Android la découpe sur un fond blanc ou noir ; les tailles déclarées doivent être réelles.

interface IconeManifeste { src: string, sizes: string, type: string, purpose?: string }
const RACINE = join(__dirname, '..', '..')
const manifeste = JSON.parse(readFileSync(join(RACINE, 'public/manifest.json'), 'utf8')) as { icons: IconeManifeste[] }

describe('icônes du manifeste', () => {
  it('aucune icône ne cumule « any maskable »', () => {
    for (const icone of manifeste.icons) {
      expect(icone.purpose ?? 'any').not.toContain(' ')
    }
  })

  it('chaque fichier existe et sa taille réelle égale la taille déclarée', async () => {
    for (const icone of manifeste.icons) {
      const chemin = join(RACINE, 'public', icone.src)
      expect(existsSync(chemin), icone.src).toBe(true)
      const meta = await sharp(chemin).metadata()
      expect(`${meta.width}x${meta.height}`, icone.src).toBe(icone.sizes)
    }
  })

  it('les icônes maskable couvrent tout le carré (4 coins opaques)', async () => {
    const maskables = manifeste.icons.filter((icone) => icone.purpose === 'maskable')
    expect(maskables.length).toBeGreaterThanOrEqual(2)
    for (const icone of maskables) {
      const { data, info } = await sharp(join(RACINE, 'public', icone.src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      const alphaA = (x: number, y: number): number | undefined => data[(y * info.width + x) * 4 + 3]
      const dernier = info.width - 1
      for (const [x, y] of [[0, 0], [dernier, 0], [0, dernier], [dernier, dernier]] as const) {
        expect(alphaA(x, y), `${icone.src} (${x},${y})`).toBe(255)
      }
    }
  })

  it('la version « any » 512 garde ses coins arrondis (transparents)', async () => {
    const { data } = await sharp(join(RACINE, 'public/brand/icone.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    expect(data[3]).toBe(0)
  })
})
