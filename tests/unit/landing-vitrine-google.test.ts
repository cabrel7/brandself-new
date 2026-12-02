// « Être trouvé » : la vitrine jouée dans le navigateur factice est du code de présentation (plus une capture),
// sans cible focalisable, et reste étiquetée comme exemple.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { VITRINE_GOOGLE_DEMO } from '../../app/data/landing'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lire = (fichier: string) => readFileSync(path.join(RACINE, 'app/components/marketing', fichier), 'utf8')

const CIBLES_FOCALISABLES = /<a\b|<button\b|<input\b|<select\b|<textarea\b|NuxtLink|tabindex|<h1\b/

describe('vitrine du navigateur factice', () => {
  it('should not contain any focusable target nor a heading of level 1', () => {
    expect(CIBLES_FOCALISABLES.test(lire('CadreVitrineGoogle.vue'))).toBe(false)
  })

  it('should be played by Trouve.vue as code and not as a screenshot', () => {
    const trouve = lire('Trouve.vue')

    expect(trouve).toContain('<MarketingCadreVitrineGoogle')
    expect(trouve).not.toContain('vitrinePc')
    expect(trouve).not.toContain('class="capture"')
  })

  it('should keep the "example" caption of the scene', () => {
    expect(lire('Trouve.vue')).toContain('Exemple : résultats fictifs.')
  })

  it('should keep the Google search field wide: full width, 584 px and 690 px caps', () => {
    const trouve = lire('Trouve.vue')

    expect(trouve).toContain('max-width: 36.5rem')
    expect(trouve).toContain('max-width: 43.125rem')
    expect(trouve).toMatch(/\.champ-recherche--compact \{\s+flex: 1;/)
  })

  it('should describe a fictive scenario with the reserved visible wording', () => {
    const texte = JSON.stringify(VITRINE_GOOGLE_DEMO)

    expect(VITRINE_GOOGLE_DEMO.nom).toBe('Dr Cabrel Nguesso')
    expect(texte).not.toMatch(/\bespace\b|\bbloc\b|\bmodule\b|\bwidget\b|\bsection\b/i)
  })
})
