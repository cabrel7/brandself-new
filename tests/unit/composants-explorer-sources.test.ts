// Explorer v1 (application) : contrat des composants et des pages, par lecture de source (aucun plugin Vue dans le
// projet Vitest : un composant monofichier ne se monte pas ici, comme pour les autres composants de l'application).
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lire = (chemin: string): string => readFileSync(path.join(RACINE, chemin), 'utf8')

const COMPOSANTS = ['ChampRecherche', 'LigneVitrine', 'ListeVitrines', 'FilAriane', 'ListeCategories', 'ListeLieux', 'PageListe']
  .map((nom) => `app/components/explorer/${nom}.vue`)
const PAGES = [
  'app/pages/explorer/index.vue',
  'app/pages/explorer/recherche.vue',
  'app/pages/explorer/categories/[slug].vue',
  'app/pages/explorer/lieux/[pays]/index.vue',
  'app/pages/explorer/lieux/[pays]/[ville].vue',
]
const TOUS = [...COMPOSANTS, ...PAGES]

function modele(source: string): string {
  return source.slice(source.indexOf('<template>'))
}

describe('ExplorerChampRecherche : formulaire sans JavaScript', () => {
  const source = lire('app/components/explorer/ChampRecherche.vue')
  const html = modele(source)

  it('vrai <form method="get"> vers /explorer/recherche, sans gestionnaire', () => {
    expect(html).toMatch(/<form[^>]*method="get"/)
    expect(html).toMatch(/<form[^>]*:action="ACTION"/)
    expect(source).toContain("const ACTION = `${EXPLORER_CHEMIN}/recherche`")
    expect(html).not.toMatch(/@submit|@input|v-model/)
  })

  it('un vrai <label for> lié au champ nommé q, contrôles natifs', () => {
    expect(html).toMatch(/<label :for="idChamp"/)
    expect(html).toMatch(/:id="idChamp"/)
    expect(html).toMatch(/name="q"/)
    expect(html).toMatch(/type="search"/)
    expect(html).toMatch(/required/)
    expect(html).toMatch(/type="submit"/)
  })
})

describe('ExplorerLigneVitrine : une ligne cliquable', () => {
  const html = modele(lire('app/components/explorer/LigneVitrine.vue'))
  it('lien natif <a :href="/username"> de 44 px minimum', () => {
    expect(html).toMatch(/<a\s[^>]*:href="href"/)
    expect(html).toContain('min-h-(--cible-tactile)')
    expect(lire('app/components/explorer/LigneVitrine.vue')).toContain('`/${props.vitrine.username}`')
    expect(lire('app/assets/css/main.css')).toMatch(/--cible-tactile:\s*2\.75rem/)
  })
  it('photo de 56 px, nom en Fraunces, accroche limitée à 2 lignes', () => {
    expect(html).toMatch(/width="56"/)
    expect(html).toMatch(/height="56"/)
    expect(html).toContain('size-14')
    expect(html).toContain('--font-titre')
    expect(html).toContain('line-clamp-2')
  })
})

describe('ExplorerListeVitrines : états et grille', () => {
  const source = lire('app/components/explorer/ListeVitrines.vue')
  const html = modele(source)
  it('erreur, vide, puis liste, dans cet ordre exclusif', () => {
    const iErreur = html.indexOf('v-if="erreur"')
    const iVide = html.indexOf('v-else-if="vitrines.length === 0"')
    const iListe = html.indexOf('<template v-else>')
    expect(iErreur).toBeGreaterThan(-1)
    expect(iVide).toBeGreaterThan(iErreur)
    expect(iListe).toBeGreaterThan(iVide)
    expect(html).toContain('role="alert"')
  })
  it('grille 1 colonne à 390, 2 à 768, 3 à 1280', () => {
    expect(html).toContain('grid-cols-1')
    expect(html).toContain('md:grid-cols-2')
    expect(html).toContain('min-[1280px]:grid-cols-3')
  })
  it('pagination par liens (NuxtLink vers ?page=), page courante signalée', () => {
    expect(html).toContain(':to="lien.href"')
    expect(html).toContain('aria-current')
    expect(html).toContain('rel="prev"')
    expect(html).toContain('rel="next"')
    expect(html).not.toMatch(/<button/)
  })
})

describe('pages : un seul h1, aucun store, rendu serveur', () => {
  it.each(PAGES)('%s', (chemin) => {
    const source = lire(chemin)
    const html = modele(source)
    const titres = chemin.endsWith('index.vue') && chemin.includes('lieux') || chemin.endsWith('[slug].vue') || chemin.endsWith('[ville].vue')
      ? modele(lire('app/components/explorer/PageListe.vue')).match(/<h1[\s>]/g) ?? []
      : html.match(/<h1[\s>]/g) ?? []
    expect(titres).toHaveLength(1)
    expect(source).not.toMatch(/defineStore|useStore|pinia|ssr:\s*false/)
  })

  it('la recherche est noindex, follow ; les listes décident par `indexable` et la page', () => {
    expect(lire('app/pages/explorer/recherche.vue')).toContain("type: 'recherche'")
    const seo = lire('app/utils/explorer-seo.ts')
    expect(seo).toContain("p.type === 'recherche' || p.page >= 2 || !p.indexable")
  })

  it('une page recréée à chaque adresse (pagination et recherche par paramètre)', () => {
    for (const chemin of PAGES.filter((p) => !p.endsWith('explorer/index.vue'))) {
      expect(lire(chemin)).toContain('route.fullPath')
    }
  })
})

describe('règles d’interface et de vocabulaire', () => {
  it.each(TOUS)('%s : couleurs par variables, jamais « section/bloc/module/widget » visible', (chemin) => {
    const source = lire(chemin)
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(source).not.toMatch(/\b(?:rgb|hsl)a?\(/)
    expect(source).not.toMatch(/i-lucide/)
    // Texte visible : contenu du <template> hors balises et attributs.
    const visible = modele(source).replace(/<[^>]*>/g, ' ').replace(/\{\{[^}]*\}\}/g, ' ')
    expect(visible).not.toMatch(/\b(?:espace|bloc|module|widget)s?\b/i)
  })

  it('les textes des pages et composants ne disent jamais « section » ni « bloc »', () => {
    for (const chemin of TOUS) {
      const sansCommentaires = lire(chemin).replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '')
      const textes = sansCommentaires.match(/'[^'\n]{12,}'/g) ?? []
      for (const texte of textes) expect(texte).not.toMatch(/\b(?:section|bloc|module|widget)s?\b/i)
    }
  })

  it('aucun lien Explorer dans une vitrine /username', () => {
    for (const chemin of ['app/pages/[username]/index.vue', 'app/components/vitrine/Pied.vue', 'app/components/vitrine/Nav.vue']) {
      expect(lire(chemin)).not.toMatch(/\/explorer|Explorer/)
    }
  })
})

describe('liens internes', () => {
  it('le pied de page (accueil comprise) mène à /explorer', () => {
    const pied = lire('app/components/marketing/Pied.vue')
    expect(pied).toContain('EXPLORER_CHEMIN')
    expect(pied).toContain("explorer: 'Explorer'")
  })
})
