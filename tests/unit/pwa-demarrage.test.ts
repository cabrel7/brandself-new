import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const RACINE = resolve(__dirname, '../..')
const lire = (chemin: string): string => readFileSync(resolve(RACINE, chemin), 'utf-8')

const css = lire('app/assets/css/main.css')
const manifeste = JSON.parse(lire('public/manifest.json')) as {
  background_color: string
  theme_color: string
  start_url: string
  scope: string
}
const config = lire('nuxt.config.ts')
const gabarit = lire('app/spa-loading-template.html')

/** `--fond` de `:root` (palette par défaut) : source unique de la couleur de fond. */
const fondRacine = /:root\s*\{[^}]*?--fond:\s*(#[0-9A-Fa-f]{6})/.exec(css)?.[1]

describe('démarrage de l’application installée : couleur de fond', () => {
  it('main.css définit --fond sur :root', () => {
    expect(fondRacine).toBeDefined()
  })

  it('manifeste : background_color et theme_color suivent --fond (pas de saut de couleur entre l’écran système et la page)', () => {
    expect(manifeste.background_color.toUpperCase()).toBe(fondRacine?.toUpperCase())
    expect(manifeste.theme_color.toUpperCase()).toBe(fondRacine?.toUpperCase())
  })

  it('nuxt.config : la couleur posée dans <html> et dans <meta theme-color> est --fond', () => {
    const constante = /const COULEUR_FOND = '(#[0-9A-Fa-f]{6})'/.exec(config)?.[1]
    expect(constante?.toUpperCase()).toBe(fondRacine?.toUpperCase())
    expect(config).toContain("{ name: 'theme-color', content: COULEUR_FOND }")
  })

  it('le fond de <html> n’est jamais posé sur une vitrine (elle porte data-palette sur <html>)', () => {
    expect(config).toContain('html:not([data-palette]){background-color:${COULEUR_FOND}}')
    expect(config).not.toMatch(/innerHTML:\s*`html\{/)
  })
})

describe('démarrage de l’application installée : portée du manifeste et écran de démarrage', () => {
  it('le manifeste reste limité au studio (S15)', () => {
    expect(manifeste.start_url).toBe('/studio/')
    expect(manifeste.scope).toBe('/studio/')
  })

  it('le gabarit n’utilise aucune couleur en dur : il lit les variables de main.css', () => {
    expect(gabarit).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/)
    expect(gabarit).not.toMatch(/\b(rgb|hsl|oklch)a?\(/)
    expect(gabarit).toContain('var(--fond)')
  })

  it('animation sobre qui respecte prefers-reduced-motion, accessible, sans texte visible', () => {
    expect(gabarit).toContain('@media (prefers-reduced-motion: reduce)')
    expect(gabarit).toContain('role="status"')
    expect(gabarit).toContain('alt=""')
  })

  it('nuxt.config désigne le gabarit (chemin explicite, relatif au dossier app/)', () => {
    expect(config).toContain("spaLoadingTemplate: 'spa-loading-template.html'")
  })

  it('aucun cache Nitro sur les pages (le HTML embarque la session ; le microcache est celui de nginx, qui contourne les sessions)', () => {
    const bloc = /routeRules:\s*\{([\s\S]*?)\n {2}\},\n/.exec(config)?.[1] ?? ''
    expect(bloc).not.toMatch(/\bcache\s*:|\bswr\s*:|\bisr\s*:|\bprerender\s*:/)
  })
})
