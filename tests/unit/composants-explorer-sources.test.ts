// Explorer v1 (application) : contrat des composants et des pages, par lecture de source (aucun plugin Vue dans le
// projet Vitest : un composant monofichier ne se monte pas ici, comme pour les autres composants de l'application).
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FILS_HERO } from '../../app/utils/explorer-hero'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lire = (chemin: string): string => readFileSync(path.join(RACINE, chemin), 'utf8')

const COMPOSANTS = ['ChampRecherche', 'CarteVitrine', 'ListeVitrines', 'FilAriane', 'ListeCategories', 'PageVille', 'PagePays', 'PageCategorie', 'PageDomaines', 'CarteLarge', 'Realisations', 'Bientot', 'Introuvable', 'FiltresActifs', 'Signature', 'ErreurListe', 'PhraseFiltre', 'professionnels/Sommaire', 'professionnels/Resultats', 'recherche/CarteResultat', 'recherche/ListeResultats', 'recherche/Resultats', 'realisations/Mur', 'realisations/Resultats', 'Prix', 'Visages', 'Entete', 'BarreBasse', 'Cadre', 'Hero', 'Fils', 'Image', 'Portrait', 'Rail', 'RailBesoins', 'RailServices', 'ALaUne', 'MurRealisations', 'BandeSelections', 'FichePortrait', 'services/Carte', 'services/Une', 'services/Rayon', 'services/Budget', 'services/Gratuits', 'services/Planche', 'services/Couverture', 'services/Resultats', 'services/AutresDomaines', 'ListeDomaines', 'Pied', 'EtatVide', 'Defilement', 'TetePage', 'TitreRubrique', 'VillesAExplorer', 'AppelCreer']
  .map((nom) => `app/components/explorer/${nom}.vue`)
const PAGES = [
  'app/pages/explorer/index.vue',
  'app/pages/explorer/recherche.vue',
  'app/pages/explorer/categories/index.vue',
  'app/pages/explorer/categories/[slug].vue',
  'app/pages/explorer/lieux/[pays]/index.vue',
  'app/pages/explorer/lieux/[pays]/[ville].vue',
  'app/pages/explorer/professionnels.vue',
  'app/pages/explorer/services.vue',
  'app/pages/explorer/realisations.vue',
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

describe('ExplorerCarteVitrine : une carte cliquable', () => {
  const source = lire('app/components/explorer/CarteVitrine.vue')
  const html = modele(source)
  it('lien natif vers /username étiré sur la carte, monogramme de repli via le portrait', () => {
    expect(html).toContain('<NuxtLink :to="href"')
    expect(source).toContain('`/${props.vitrine.username}`')
    expect(html).toContain('after:absolute after:inset-0')
    expect(html).toContain('<ExplorerPortrait')
    expect(modele(lire('app/components/explorer/Portrait.vue'))).toContain('initiales')
  })
  it('aucune note, aucun badge « vérifié »', () => {
    expect(html).not.toMatch(/avis|vérifi|star|i-ph-seal-check|i-ph-check-circle/i)
  })
})

describe('Accueil hub : chaque rangée dépend de ses données', () => {
  const html = modele(lire('app/pages/explorer/index.vue'))
  it.each(['ExplorerRailBesoins v-if="rangees.besoins"', 'ExplorerALaUne v-if="aLaUne"', 'v-if="rangees.realisations"', 'ExplorerRailServices v-if="rangees.services"', 'ExplorerBandeSelections v-if="rangees.selections"', 'ExplorerListeDomaines v-if="domaines.length > 0"', 'ExplorerVillesAExplorer v-if="rangees.villes"'])('%s', (extrait) => {
    expect(html).toContain(extrait)
  })
  it('fiches : ni disponibilité ni créneau (non implémentés), pas de tableau', () => {
    for (const nom of ['FichePortrait', 'services/Carte', 'services/AutresDomaines', 'services/Planche', 'ALaUne', 'recherche/CarteResultat', 'realisations/Mur']) {
      expect(modele(lire(`app/components/explorer/${nom}.vue`))).not.toMatch(/créneau|Disponible cette semaine|<table|<thead/i)
    }
  })
  it('les flèches des rails n’apparaissent qu’après le montage', () => {
    const rail = lire('app/components/explorer/Rail.vue')
    expect(modele(rail)).toContain('v-if="actif"')
    // … et seulement si quelque chose dépasse.
    expect(rail).toContain('monte.value && (peutReculer.value || peutAvancer.value)')
  })
  it('un rail reste dans la colonne de la page, sans barre de défilement visible', () => {
    const html = modele(lire('app/components/explorer/Rail.vue'))
    expect(html).toContain('max-w-290 overflow-hidden')
    expect(html).toContain('[scrollbar-width:none]')
    expect(html).toContain('[&::-webkit-scrollbar]:hidden')
    expect(html).toContain('tabindex="0"')
  })
  it('un service sans image est typographique : ni icône, ni teinte, ni pastille, ni photo d’un autre', () => {
    for (const nom of ['services/Carte', 'services/Une', 'services/Rayon', 'services/AutresDomaines', 'services/Planche', 'services/Gratuits', 'RailServices', 'Prix']) {
      const source = lire(`app/components/explorer/${nom}.vue`)
      expect(source, nom).not.toMatch(/i-ph-briefcase|data-teinte|--teinte-/)
      expect(source, nom).not.toMatch(/service\.vitrine\.photo/)
    }
    expect(modele(lire('app/components/explorer/services/Carte.vue'))).toContain('v-if="image"')
    // Le prix (« Sur devis » compris) est du texte : aucun fond ni bord arrondi.
    expect(modele(lire('app/components/explorer/Prix.vue'))).not.toMatch(/rounded|bg-/)
  })
  it('les portraits sont recadrés (object-cover, haut du cadre), jamais contenus sur fond noir', () => {
    expect(modele(lire('app/components/explorer/Portrait.vue'))).toContain('object-cover object-top')
    for (const nom of ['FichePortrait', 'CarteVitrine', 'ALaUne', 'Portrait']) expect(modele(lire(`app/components/explorer/${nom}.vue`))).not.toContain('object-contain')
  })
  it('l’image de l’appel aux professionnels a ses dimensions et un fond de repli', () => {
    const html = modele(lire('app/components/explorer/AppelCreer.vue'))
    expect(html).toContain(':width="VISUEL.largeur"')
    expect(html).toContain(':height="VISUEL.hauteur"')
    expect(html).toContain('bg-(--nuit)')
  })
})

describe('ExplorerHero et fils : client seulement, mouvement réduit respecté', () => {
  it('un seul h1 ; le canvas n’existe qu’après le montage', () => {
    expect(modele(lire('app/components/explorer/Hero.vue')).match(/<h1[\s>]/g) ?? []).toHaveLength(1)
    expect(modele(lire('app/components/explorer/Fils.vue'))).toContain('v-if="monte"')
  })
  it('densité plafonnée, pause hors écran et onglet caché, image fixe si mouvement réduit', () => {
    const source = lire('app/composables/useFilsHero.ts')
    expect(source).toContain('FILS_HERO.densiteMax')
    expect(source).toContain('IntersectionObserver')
    expect(source).toContain('visibilitychange')
    expect(source).toContain('prefers-reduced-motion')
  })
  it('téléphone et tablette (moins de 1024 px, ou écran tactile), une image fixe : la boucle ne démarre jamais', () => {
    const source = lire('app/composables/useFilsHero.ts')
    expect(FILS_HERO.largeurAnimee).toBe(1024)
    expect(source).toContain("window.innerWidth < FILS_HERO.largeurAnimee || window.matchMedia('(pointer: coarse)').matches")
    expect(source).toContain('fixe = petitAppareil()')
    expect(source).toContain('const immobile = (): boolean => fixe || mouvementReduit()')
    expect(source).toContain('if (enCours || immobile()) return')
  })
})

describe('Barre du haut : l’état connecté se lit après l’hydratation', () => {
  it('jamais de session lue au rendu serveur', () => {
    const source = lire('app/composables/useExplorerConnecte.ts')
    expect(source).toContain('onMounted')
    expect(modele(lire('app/components/explorer/Entete.vue'))).toContain('v-if="connecte"')
  })
})

describe('Défilement infini : un composable, jamais de pagination à numéros', () => {
  it('sentinelle observée, dédoublonnage, annulation, lien rel="next" dans le HTML rendu serveur', () => {
    const composable = lire('app/composables/useDefilementInfini.ts')
    expect(composable).toContain('IntersectionObserver')
    expect(composable).toContain('AbortController')
    expect(composable).toContain('vues.has(cle)')
    const html = modele(lire('app/components/explorer/Defilement.vue'))
    expect(html).not.toContain('<noscript>')
    expect(html).toContain('rel="next"')
    expect(html).toContain('v-if="hrefSuivant"')
    expect(lire('app/components/explorer/Defilement.vue')).toContain("rel: 'next'")
  })
  it.each(PAGES)('%s ne contient aucune pagination à numéros', (chemin) => {
    expect(lire(chemin)).not.toContain('construirePaginationExplorer')
  })
})

describe('ExplorerListeVitrines : états', () => {
  const html = modele(lire('app/components/explorer/ListeVitrines.vue'))
  it('erreur, vide, puis liste, dans cet ordre exclusif', () => {
    const iErreur = html.indexOf('v-if="erreur"')
    const iVide = html.indexOf('v-else-if="vitrines.length === 0"')
    const iListe = html.indexOf('<template v-else>')
    expect(iErreur).toBeGreaterThan(-1)
    expect(iVide).toBeGreaterThan(iErreur)
    expect(iListe).toBeGreaterThan(iVide)
    expect(html).toContain('role="alert"')
  })
  it('ni bouton « page suivante » ni numéros de page', () => {
    expect(html).not.toMatch(/<button|aria-current/)
  })
})

describe('pages : un seul h1, aucun store, rendu serveur', () => {
  it.each(PAGES)('%s', (chemin) => {
    const source = lire(chemin)
    const html = modele(source)
    const titres = chemin.endsWith('index.vue') && /lieux|categories/.test(chemin) || chemin.endsWith('[slug].vue') || chemin.endsWith('[ville].vue') || /professionnels|services|recherche|realisations/.test(chemin)
      ? modele(lire('app/components/explorer/TetePage.vue')).match(/<h1[\s>]/g) ?? []
      : chemin.endsWith('explorer/index.vue')
        ? modele(lire('app/components/explorer/Hero.vue')).match(/<h1[\s>]/g) ?? []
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
    // Sans paramètre d'adresse : l'accueil et la page des domaines.
    for (const chemin of PAGES.filter((p) => !/(?:explorer|categories)\/index\.vue$/.test(p))) {
      expect(lire(chemin)).toContain('route.fullPath')
    }
  })
})

describe('0 vitrine : jamais de compteur', () => {
  it('les listes de domaines et de lieux ne montrent un nombre que s’il est positif', () => {
    expect(modele(lire('app/components/explorer/ListeDomaines.vue'))).toContain('v-if="domaine.nombre > 0"')
    expect(modele(lire('app/components/explorer/ListeCategories.vue'))).toContain('v-if="entree.nombre"')
    expect(modele(lire('app/components/explorer/VillesAExplorer.vue'))).toContain('v-if="pays.nombre > 0"')
  })
  it.each(['PageVille', 'PagePays', 'PageCategorie'])('%s : une page sans vitrine le dit et propose une suite, sans rien promettre', (nom) => {
    const html = modele(lire(`app/components/explorer/${nom}.vue`))
    expect(html).toContain('Aucune vitrine')
    expect(html).not.toMatch(/se préparent|Bientôt/)
    expect(html).toMatch(/<ExplorerBientot\s+v-if="donnees\.total === 0"/)
  })
})

describe('état vide : une sortie pour qui cherche', () => {
  it('l’action principale est celle de l’appelant ; « Créer ma vitrine » n’est qu’un lien', () => {
    const html = modele(lire('app/components/explorer/EtatVide.vue'))
    expect(html.match(/<BsButton/g)).toHaveLength(1)
    expect(html).toContain('<BsButton :to="href"')
    expect(html).toContain('<NuxtLink :to="CHEMIN_CREER_VITRINE"')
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

describe('PhraseFiltre : la phrase « Je cherche… » marche avec et sans JavaScript', () => {
  const source = lire('app/components/explorer/PhraseFiltre.vue')
  const html = modele(source)
  it('formulaire GET, listes nommées et étiquetées ; le bouton n’est masqué que si les scripts sont actifs', () => {
    expect(html).toMatch(/<form[^>]*method="get"/)
    expect(html).toContain('<label :for="`filtre-${liste.nom}`"')
    expect(html).toContain('@change="surChoix(liste.nom)"')
    expect(html).toMatch(/<BsButton type="submit" class="\[@media\(scripting:enabled\)\]:hidden!"/)
  })
  it('un choix sans résultat est désactivé, jamais celui qui est en cours', () => {
    expect(html).toContain(':disabled="option.nombre === 0 && option.valeur !== liste.actuel"')
  })
})

describe('prix : à la couleur du texte, l’accent est réservé à ce qui se touche', () => {
  it('Prix.vue', () => {
    expect(modele(lire('app/components/explorer/Prix.vue'))).not.toContain('text-accent')
  })
})

describe('échec d’une liste : dans la page, jamais en pleine page', () => {
  it.each(['services', 'professionnels', 'realisations', 'recherche'])('%s montre ErreurListe avec un nouvel essai', (nom) => {
    expect(modele(lire(`app/pages/explorer/${nom}.vue`))).toMatch(/<ExplorerErreurListe v-if="erreur|v-if="erreur[^>]*>\s*<ExplorerErreurListe/)
  })
  it('l’état d’erreur rendu par le serveur répond 503', () => {
    expect(lire('app/components/explorer/ErreurListe.vue')).toContain('setResponseStatus(evenement, HTTP_UNAVAILABLE)')
  })
})

describe('accueil : « Toutes les réalisations » mène à la page Réalisations', () => {
  it('lien et libellé', () => {
    const source = lire('app/pages/explorer/index.vue')
    expect(source).toContain('toutesRealisations: \'Toutes les réalisations\'')
    expect(modele(source)).toContain(':to="CHEMIN_REALISATIONS"')
  })
})
