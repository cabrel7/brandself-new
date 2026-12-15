import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Retours du propriétaire : « Créer ma vitrine » de la barre du haut doit viser le champ du hero (pas celui du bas),
// et « Tarifs » doit mener à la page /tarifs, jamais à une ancre. Un utilisateur connecté qui ouvre « / » va au studio.

const RACINE = join(__dirname, '..', '..')
const lire = (chemin: string): string => readFileSync(join(RACINE, chemin), 'utf8')

const liens = lire('app/composables/useLiensMarketing.ts')
const hero = lire('app/components/marketing/Hero.vue')
const middleware = lire('app/middleware/accueil-connecte.global.ts')

describe('liens de l’en-tête de la landing', () => {
  it('« Créer ma vitrine » vise le champ d’adresse du hero (#adresse), qui existe dans le hero', () => {
    expect(liens).toMatch(/ANCRE_CREER\s*=\s*'#adresse'/)
    expect(hero).toContain('id="adresse"')
    expect(hero).toContain('<MarketingAdresse')
  })

  it('« Tarifs » mène toujours à la page /tarifs, sur l’accueil comme ailleurs', () => {
    // Le cas des tarifs est traité AVANT le cas « sur l’accueil » : il ne renvoie jamais l’ancre.
    const positionTarifs = liens.indexOf('if (ancre === ANCRE_TARIFS) return ROUTE_TARIFS')
    const positionAccueil = liens.indexOf('if (surAccueil.value) return ancre')
    expect(positionTarifs).toBeGreaterThan(-1)
    expect(positionAccueil).toBeGreaterThan(positionTarifs)
  })
})

describe('accueil et utilisateur connecté', () => {
  it('seule « / » est redirigée, vers le studio, jamais sur l’hôte d’administration', () => {
    expect(middleware).toContain("CHEMIN_ACCUEIL = '/'")
    expect(middleware).toContain("CHEMIN_STUDIO = '/studio'")
    expect(middleware).toContain('to.path !== CHEMIN_ACCUEIL')
    expect(middleware).toContain('useHoteAdmin()')
    expect(middleware).toContain('loggedIn.value')
  })
})
