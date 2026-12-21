// Chargement des photos de la page d'accueil : peu de variantes par photo (le serveur redimensionne à la volée, dans le même
// processus que le rendu des pages), aucune largeur libre, une seule densité, `sizes` déclaré, chargement différé.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lire = (fichier: string) => readFileSync(path.join(RACINE, fichier), 'utf8')
const marketing = (fichier: string) => lire(`app/components/marketing/${fichier}`)

const COMPOSANTS_PHOTO = ['CadreVitrineGoogle.vue', 'CadreRealisation.vue', 'CadreServices.vue', 'CadreLienBio.vue', 'PourQui.vue']
const composable = lire('app/composables/useImageLanding.ts')

describe('photos de la page d’accueil : jeu de largeurs normalisé', () => {
  it('should offer only two base widths, 480 and 960', () => {
    expect(composable).toMatch(/LARGEURS_LANDING = \{ vignette: 480, grande: 960 \} as const/)
  })

  it('should never enlarge a photo beyond its source, and declare the requested width in sizes', () => {
    expect(composable).toContain('Math.min(LARGEURS_LANDING[taille], width)')
    expect(composable).toContain('sizes: `${cible}px`')
  })

  it.each(COMPOSANTS_PHOTO)('should not request a free width in %s', (fichier) => {
    const source = marketing(fichier)

    expect(source).not.toMatch(/useImageLanding\([^)]*,\s*\d/)
    expect(source).not.toMatch(/\bLARGEUR_[A-Z_]*\s*=\s*\d/)
  })
})

describe('photos de la page d’accueil : attributs de chargement', () => {
  it.each(COMPOSANTS_PHOTO)('should declare sizes, a single density, and lazy async loading in %s', (fichier) => {
    const source = marketing(fichier)
    const images = source.match(/<img\b[^>]*>/gs) ?? []

    expect(images.length).toBeGreaterThan(0)
    expect(source).toMatch(/<NuxtImg[^>]*:sizes="[\w.]+\.sizes"[^>]*\sdensities="1"/s)
    for (const image of images) {
      expect(image).toContain(':sizes="imgAttrs.sizes"')
      expect(image).toContain('loading="lazy"')
      expect(image).toContain('decoding="async"')
      expect(image).toMatch(/\balt=""/)
      expect(image).not.toMatch(/fetchpriority|loading="eager"/)
    }
  })

  it('should keep the Google logos lazy and asynchronous', () => {
    const logos = marketing('Trouve.vue').match(/<img class="logo-[^>]*>/g) ?? []

    expect(logos).toHaveLength(2)
    for (const logo of logos) expect(logo).toMatch(/loading="lazy" decoding="async"/)
  })

  it('should keep data-nosnippet on the frames that carry photos', () => {
    for (const fichier of ['CadreVitrineGoogle.vue', 'CadreRealisation.vue', 'CadreServices.vue', 'CadreLienBio.vue']) {
      expect(marketing(fichier), fichier).toMatch(/<div[^>]*\sdata-nosnippet(?=[\s>])/)
    }
  })
})
