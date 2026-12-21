import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cheminAvecMiseAJour } from '../../app/utils/pwa-maj'

// Régression : `nuxt-skew-protection` (tiré par @nuxtjs/seo) enregistrait un second service worker sur la portée `/`.
// Notre `/sw.js` le remplaçait à la première visite et l'application affichait « Une nouvelle version est disponible ».

const RACINE = join(__dirname, '..', '..')
const configuration = readFileSync(join(RACINE, 'nuxt.config.ts'), 'utf8')

describe('un seul service worker', () => {
  it('le module de protection contre les versions périmées (second service worker) est désactivé', () => {
    expect(configuration).toMatch(/skewProtection:\s*\{\s*enabled:\s*false\s*\}/)
  })
})

describe('cheminAvecMiseAJour : le message n’existe que dans le studio', () => {
  it.each(['/studio', '/studio/', '/studio/agenda', '/studio/services/abc'])('%s : oui', (chemin) => {
    expect(cheminAvecMiseAJour(chemin)).toBe(true)
  })

  it.each(['/', '/tarifs', '/connexion', '/cabrel-levis', '/cabrel-levis/services', '/studios', '/studio-autre'])('%s : non', (chemin) => {
    expect(cheminAvecMiseAJour(chemin)).toBe(false)
  })
})
