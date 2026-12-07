// Page d'accueil : les cadres de démonstration (fausse page Google, fausse vitrine, vitrines d'exemple) ne composent pas
// l'extrait Google de la page (`data-nosnippet`) et ne contiennent aucun lien vers la vitrine d'exemple, qui n'existe pas
// en production (lien interne cassé = 404 sur la page la plus explorée).
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DOSSIER = path.join(RACINE, 'app/components/marketing')
const lire = (fichier: string) => readFileSync(path.join(DOSSIER, fichier), 'utf8')

const CADRES = [
  'CadreVitrineGoogle.vue',
  'CadreTelephone.vue',
  'CadreLienBio.vue',
  'CadreServices.vue',
  'CadreRealisation.vue',
  'CadreTemoignages.vue',
]

describe('cadres de démonstration : extrait Google', () => {
  it.each(CADRES)('should mark %s with data-nosnippet on its root element', (fichier) => {
    expect(lire(fichier)).toMatch(/<div[^>]*\sdata-nosnippet(?=[\s>])/)
  })

  it('should mark the whole fake browser (fake results page and fake vitrine) with data-nosnippet', () => {
    const trouve = lire('Trouve.vue')

    expect(trouve).toMatch(/<div\s[^>]*class="navigateur"[^>]*\sdata-nosnippet(?=[\s>])/s)
    expect(trouve).toContain('scene-resultats')
    expect(trouve).toContain('scene-vitrine')
  })

  it('should state that data-nosnippet does not remove the text from the index', () => {
    expect(lire('Trouve.vue')).toMatch(/ne l'exclut PAS de l'indexation/)
  })
})

describe('cadres de démonstration : aucun lien vers la vitrine d’exemple', () => {
  const fichiers = readdirSync(DOSSIER).filter(nom => nom.endsWith('.vue'))
  const landing = readFileSync(path.join(RACINE, 'app/data/landing.ts'), 'utf8')

  it.each(fichiers)('should not write an href to /dr-cabrel in %s', (fichier) => {
    expect(lire(fichier)).not.toMatch(/href="\/dr-cabrel/)
  })

  it('should not write an href to /dr-cabrel in app/data/landing.ts', () => {
    expect(landing).not.toMatch(/href[=:]\s*['"`]\/dr-cabrel/)
  })

  it('should not feed the sample route to any link of the marketing components', () => {
    for (const fichier of fichiers) {
      expect(lire(fichier), fichier).not.toMatch(/(href|:to)\s*[:=][^\n]*ROUTE_EXEMPLE/)
    }
  })

  it('should render the bio-link frame without the real-page components that emit links', () => {
    const source = lire('CadreLienBio.vue')

    expect(source).not.toContain('<VitrineLienBioActions')
    expect(source).not.toContain('<VitrineLienBioReseaux')
    expect(source).not.toContain('<NuxtLink')
    expect(source).not.toMatch(/<a\b/)
  })
})
