import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Explorer, studio : étanchéité entre le public et le studio. Les pages publiques (`/explorer`, `/<username>`) sont rendues SANS cookie :
// elles ne doivent ni appeler `/api/studio`, ni contenir les mots du studio (« Apparaître dans Explorer »), ni lire le motif d'exclusion.
// Le motif n'est lisible que par le propriétaire, dans la réponse `GET /api/studio/explorer`. Test de SOURCE : le rendu HTML complet d'une
// page Nuxt n'est pas testable en intégration (pas de serveur Nuxt sous Vitest) ; la preuve de bout en bout relève de l'e2e.

const RACINE = path.resolve(import.meta.dirname, '../..')
const PHRASE_STUDIO = 'Apparaître dans Explorer'

/** Fichiers (chemins relatifs à la racine) sous un dossier ou un fichier, récursivement ; vide si absent. */
function fichiers(relatif: string): string[] {
  const absolu = path.join(RACINE, relatif)
  if (!existsSync(absolu)) return []
  if (statSync(absolu).isFile()) return [relatif]
  return (readdirSync(absolu, { recursive: true }) as string[])
    .map((enfant) => path.join(relatif, enfant))
    .filter((f) => statSync(path.join(RACINE, f)).isFile() && /\.(vue|ts)$/.test(f))
}

const lire = (relatif: string): string => readFileSync(path.join(RACINE, relatif), 'utf8')

/** Ce que le public (visiteur sans cookie) reçoit : pages et composants d'Explorer et de la vitrine publique. */
const PAGES_PUBLIQUES = [
  ...fichiers('app/pages/explorer'),
  ...fichiers('app/pages/[username]'),
  ...fichiers('app/pages/@[username].vue'),
  ...fichiers('app/components/explorer'),
  ...fichiers('app/components/vitrine'),
]

/** Routes et services serveur du public : ils ne lisent jamais le motif d'exclusion. */
const SERVEUR_PUBLIC = [
  ...fichiers('server/api/explorer'),
  ...fichiers('server/api/public'),
  ...['catalogue', 'listes', 'recherche', 'sitemap', 'compteurs', 'visibilite', 'colonnes', 'ferme', 'limite'].flatMap((nom) => fichiers(`server/services/explorer/${nom}.ts`)),
]

describe('étanchéité public / studio d’Explorer', () => {
  it('should find the public sources to check (guard against an empty scan)', () => {
    expect(PAGES_PUBLIQUES.length).toBeGreaterThan(10)
    expect(SERVEUR_PUBLIC.length).toBeGreaterThan(10)
  })

  it('should never call /api/studio from a public page or component', () => {
    const fautifs = PAGES_PUBLIQUES.filter((f) => lire(f).includes('/api/studio'))
    expect(fautifs).toEqual([])
  })

  it('should never carry the studio wording « Apparaître dans Explorer » in a public page or component', () => {
    const fautifs = PAGES_PUBLIQUES.filter((f) => lire(f).includes(PHRASE_STUDIO))
    expect(fautifs).toEqual([])
  })

  it('should never read the exclusion reason (explorer_exclusion_motif) in a public route or service', () => {
    const fautifs = SERVEUR_PUBLIC.filter((f) => /xclusionMotif|exclusion_motif/.test(lire(f)))
    expect(fautifs).toEqual([])
  })

  it('should carry the studio wording « Apparaître dans Explorer » in the studio (the switch exists there, and only there)', () => {
    const studio = [...fichiers('app/pages/studio'), ...fichiers('app/components/studio'), ...fichiers('app/components').filter((f) => /\/Studio[^/]*\.vue$/.test(f))]
    const avecPhrase = studio.filter((f) => lire(f).includes(PHRASE_STUDIO))
    expect(avecPhrase.length).toBeGreaterThanOrEqual(1)
  })
})
