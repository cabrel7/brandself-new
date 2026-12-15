// « Être trouvé » : la vitrine jouée dans le navigateur factice est du code de présentation (plus une capture),
// sans cible focalisable, et reste étiquetée comme exemple.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { LIEN_BIO_DEMO, REALISATION_DEMO, RESEAUX_DEMO, SERVICES_DEMO, TEMOIGNAGES_DEMO, VITRINE_GOOGLE_DEMO } from '../../app/data/landing'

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

  it('should keep the networks of the bio-link frame identical to the real page icons', () => {
    const reelle = readFileSync(path.join(RACINE, 'app/components/vitrine/LienBioReseaux.vue'), 'utf8')

    expect(LIEN_BIO_DEMO.reseaux).toBe(RESEAUX_DEMO)
    for (const reseau of RESEAUX_DEMO) expect(reelle).toContain(`${reseau.cle}: '${reseau.icone}'`)
  })

  it('should not shrink the bio-link frame on small screens (rendered text keeps the size of the real page)', () => {
    const telephone = lire('CadreTelephone.vue')
    const [petitEcran = ''] = telephone.split('@media (min-width: 60.0625rem)')

    expect(petitEcran).not.toContain('zoom')
    expect(telephone).toMatch(/zoom: 0\.86/)
  })
})

describe('vitrine du navigateur factice : page d’accueil de la vitrine (et non « lien en bio »)', () => {
  const source = lire('CadreVitrineGoogle.vue')
  const reelle = (fichier: string) => readFileSync(path.join(RACINE, 'app/components/vitrine', fichier), 'utf8')

  it('should not write any href, link or button element', () => {
    expect(source).not.toMatch(/\bhref\b/)
    expect(source).not.toMatch(/\b:?to=/)
    expect(source).not.toMatch(/<UButton|<NuxtLink|<button\b/)
  })

  it('should keep data-nosnippet on its root and a literal alt="" on every photo', () => {
    expect(source).toMatch(/<div class="vitrine" data-nosnippet>/)
    const images = source.match(/<img\b[^>]*>/gs) ?? []

    expect(images.length).toBeGreaterThanOrEqual(3)
    for (const image of images) expect(image).toMatch(/\balt=""/)
  })

  it('should no longer describe or show the bio-link page', () => {
    expect(source).not.toMatch(/lien en bio|lien-en-bio|LienBio/i)
    expect(source).not.toMatch(/Partager|Suivez-moi/)
    expect(JSON.stringify(VITRINE_GOOGLE_DEMO)).not.toMatch(/lien en bio|Suivez-moi|Partager/i)
  })

  it('should show the sections of the real home page, in the same order', () => {
    const ordre = ['class="entete"', 'class="hero"', 'partie--services', 'class="realisation"', 'class="temoignage"', 'class="pied"']
    const positions = ordre.map(marque => source.indexOf(marque))

    expect(positions.every(position => position >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  it('should use the navigation, labels and calls to action of the real vitrine components', () => {
    const nav = reelle('Nav.vue')
    const hero = reelle('Hero.vue')
    const services = reelle('ServicesALaUne.vue')

    for (const libelle of VITRINE_GOOGLE_DEMO.navigation) expect(nav).toContain(`'${libelle}'`)
    expect(nav).toContain(VITRINE_GOOGLE_DEMO.reserverNav)
    expect(hero).toContain(VITRINE_GOOGLE_DEMO.reserver)
    expect(hero).toContain(VITRINE_GOOGLE_DEMO.whatsapp)
    expect(hero).toContain(VITRINE_GOOGLE_DEMO.creneau.etiquette)
    expect(services).toContain(VITRINE_GOOGLE_DEMO.services.surtitre)
    expect(services).toContain(VITRINE_GOOGLE_DEMO.services.titre)
    expect(services).toContain(VITRINE_GOOGLE_DEMO.services.tous)
  })

  it('should keep the container-query layout and take no colour literal', () => {
    expect(source).toContain('container-type: inline-size')
    expect(source).toMatch(/@container \(min-width: 40rem\)/)
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/)
  })

  it('should stay fictive: no real contact point, example testimony taken from the labelled demo data', () => {
    const texte = JSON.stringify(VITRINE_GOOGLE_DEMO)

    expect(texte).not.toMatch(/https?:\/\/|\+\d{6,}|jesuis\.pro|\bcabrel-levis\b/i)
    expect(VITRINE_GOOGLE_DEMO.pied.email).toMatch(/@exemple\./)
    expect(source).toContain('TEMOIGNAGES_DEMO')
    expect(TEMOIGNAGES_DEMO.length).toBeGreaterThan(0)
    expect(SERVICES_DEMO.length).toBeGreaterThan(0)
    expect(REALISATION_DEMO.total).toBeGreaterThan(0)
  })

  it('should pace the single scroll of the scene for the taller page', () => {
    const trouve = lire('Trouve.vue')

    expect(trouve).toMatch(/animation: derive 26s ease-in-out 600ms 1 forwards/)
    expect(trouve).toContain('prefers-reduced-motion: reduce')
  })
})
