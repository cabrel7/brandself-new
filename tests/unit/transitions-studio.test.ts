import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('app/assets/css/transitions.css', 'utf-8')
const config = readFileSync('nuxt.config.ts', 'utf-8')
const DUREE_MAX_MS = 220
const PROPRIETES_INTERDITES = /(?:^|[\s,])(?:width|height|top|left|right|bottom|margin|padding)\s*[,;)]/

describe('transitions du studio', () => {
  it('est enregistrée dans la configuration Nuxt', () => {
    expect(config).toContain("'~/assets/css/transitions.css'")
  })

  it('garde chaque durée à 220 ms ou moins', () => {
    const durees = [...css.matchAll(/--duree-transition-[\w-]+:\s*(\d+)ms/g)].map((m) => Number(m[1]))
    expect(durees.length).toBeGreaterThanOrEqual(4)
    for (const d of durees) expect(d).toBeLessThanOrEqual(DUREE_MAX_MS)
  })

  it('n\'anime que transform, opacity et color', () => {
    const declarations = [...css.matchAll(/transition:\s*([^;]+);/g)].map((m) => m[1])
    for (const d of declarations) expect(d).not.toMatch(PROPRIETES_INTERDITES)
  })

  it('n\'utilise aucune couleur en dur', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i)
  })

  it('coupe animations et transitions sous prefers-reduced-motion', () => {
    const bloc = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(bloc).toContain('animation: none')
    expect(bloc).toContain('transition: none')
  })
})
