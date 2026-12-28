// S12 : SEO, GEO et performance. Module PUR (aucun import Nuxt/Nitro, aucun secret) :
// importé par nuxt.config.ts, le serveur, l'application et les tests.
import { MARQUE } from './brand'
import { estUsernameDemo } from './demo'
import { partageUrl } from './medias'
import { isReserved } from './reserved'

// ---------------------------------------------------------------------------
// Bornes et gabarits de texte
// ---------------------------------------------------------------------------

export const SEO_TITRE_MIN = 30
export const SEO_TITRE_MAX = 70
/**
 * Longueur maximale du `<title>` FINAL d'une page de vitrine. `useSeoVitrine` pose `titleTemplate: '%s'` : aucun suffixe de
 * marque n'est ajouté, la longueur du titre construit est donc celle du `<title>` rendu.
 */
export const SEO_TITRE_PAGE_MAX = 60
export const SEO_TITRE_SERVICE_MAX = SEO_TITRE_PAGE_MAX
/** Longueur visée d'un extrait de description de service ou de réalisation (ellipse comprise). */
export const SEO_DESCRIPTION_EXTRAIT_MAX = 155
/** Une coupe sur fin de phrase n'est retenue que si elle garde au moins cette part de l'extrait. */
export const SEO_DESCRIPTION_PHRASE_MIN = 80
export const SEO_DESCRIPTION_MIN = 50
export const SEO_DESCRIPTION_MAX = 160
/**
 * Titre généré par l'IA (décision #24) : seul le fragment « ce que fait la personne et où ». Publié sous la forme
 * « {nomAffiche} — {titre IA} » : 50 + séparateur + 17 (« Dr Cabrel Nguesso ») reste dans SEO_TITRE_MAX. Les bornes
 * de la description générée sont celles de la description saisie (SEO_DESCRIPTION_MIN/MAX). Source de vérité des
 * CHECK `vitrines_seo_ia_*` (migration 0027) : garder synchronisées.
 */
export const SEO_IA_TITRE_MIN = 10
export const SEO_IA_TITRE_MAX = 50
export const SITE_DESCRIPTION =
  'Votre vitrine en ligne, à votre nom : vos services, réalisations et témoignages au même endroit, pour être trouvé et contacté. Gratuit pour commencer.'
export const SEPARATEUR_TITRE = ' — '
export const ELLIPSE = '…'
export const PAYS_DEFAUT_LOCALE = 'FR'
/** Nombre maximal de titres cités dans la description d'une liste. */
export const DESCRIPTION_TITRES_MAX = 4

// ---------------------------------------------------------------------------
// Cache HTML (microcache nginx) et indexation
// ---------------------------------------------------------------------------

export const CACHE_HTML_TTL_S = 10
export const CACHE_HTML_ROUTES = [
  '/',
  '/tarifs',
  '/:u',
  '/:u/services',
  '/:u/services/:slug',
  '/:u/realisations',
  '/:u/realisations/:slug',
  '/@:u',
  // Explorer : accueil, catégories et lieux (jamais la recherche, les favoris, ni une URL à paramètres).
  '/explorer',
  '/explorer/categories',
  '/explorer/categories/:slug',
  '/explorer/lieux/:pays',
  '/explorer/lieux/:pays/:ville',
] as const

export type DirectiveRobots = 'noindex, follow' | 'noindex, nofollow'

/** Appliquée par `routeRules.robots` (meta + `X-Robots-Tag`). `/@*` : posé par la page elle-même. */
export const NOINDEX_ROUTES: Readonly<Record<string, DirectiveRobots>> = {
  '/studio/**': 'noindex, nofollow',
  '/onboarding': 'noindex, nofollow',
  '/connexion/**': 'noindex, nofollow',
  '/desabonnement': 'noindex, nofollow',
  '/*/reserver/**': 'noindex, nofollow',
  '/*/agenda': 'noindex, follow',
  '/*/contact': 'noindex, follow',
  // Ajoutées après S12 : serveur MCP et découverte OAuth (les clients lisent `/.well-known/oauth-*` : l'en-tête
  // n'empêche aucun accès), routes de Better Auth. `/connexion/**` couvre aussi `/connexion` (radix3).
  '/mcp': 'noindex, nofollow',
  '/.well-known/**': 'noindex, nofollow',
  '/api/auth/**': 'noindex, nofollow',
  // Explorer : la recherche et les favoris ne sont jamais indexés. Les pages de catégorie et de lieu portent leur propre directive,
  // qui dépend des données (moins de vitrines que le seuil, ou page 2 et suivantes : `noindex, follow`) : posée par la page.
  '/explorer/recherche': 'noindex, follow',
  '/explorer/favoris': 'noindex, nofollow',
}
/** `/@*` n'est pas exprimable en route rule (radix3 : pas de joker partiel) : la page pose elle-même la directive. */
export const NOINDEX_LIEN_BIO: DirectiveRobots = 'noindex, follow'

export type PageVitrine =
  | 'accueil'
  | 'services'
  | 'service'
  | 'realisations'
  | 'realisation'
  | 'agenda'
  | 'contact'
  | 'lien-bio'

/** Vitrine de démonstration (préfixe `demo-`) : jamais indexée ni suivie, quelle que soit la page. */
export const NOINDEX_DEMO: DirectiveRobots = 'noindex, nofollow'

/**
 * Directive d'une page de vitrine : `null` = indexable (le module robots décide, y compris `noindex` en préproduction).
 * Le nom d'utilisateur, quand il est connu, fait passer une vitrine de démonstration en `noindex, nofollow` sur toutes ses pages.
 */
export function directiveRobotsPage(page: PageVitrine, username?: string): DirectiveRobots | null {
  if (username !== undefined && estUsernameDemo(username)) return NOINDEX_DEMO
  switch (page) {
    case 'agenda': return NOINDEX_ROUTES['/*/agenda'] ?? null
    case 'contact': return NOINDEX_ROUTES['/*/contact'] ?? null
    case 'lien-bio': return NOINDEX_LIEN_BIO
    default: return null
  }
}

// ---------------------------------------------------------------------------
// robots.txt et politique des robots d'IA
// ---------------------------------------------------------------------------

// `Disallow` est un préfixe : `/studio` bloquerait la vitrine `/studio-dupont` (seul le mot exact est réservé).
// `/x$` (fin d'URL) + `/x/` ciblent la seule route ; `/api/` et `/.well-known/` ne peuvent pas être un username.
export const ROBOTS_DISALLOW = [
  '/studio$',
  '/studio/',
  '/onboarding$',
  '/onboarding/',
  '/connexion$',
  '/connexion/',
  '/desabonnement$',
  '/desabonnement/',
  '/api/',
  '/mcp$',
  '/mcp/',
  '/.well-known/',
] as const
export const ROBOTS_ALLOW = ['/'] as const
export const ROBOTS_USER_AGENT_TOUS = '*'
export const ROBOTS_IA_POLITIQUES = ['recherche_seulement', 'tout_autoriser', 'tout_bloquer'] as const
export type RobotsIaPolitique = (typeof ROBOTS_IA_POLITIQUES)[number]
export const ROBOTS_IA_POLITIQUE_DEFAUT: RobotsIaPolitique = 'recherche_seulement'
export const ROBOTS_IA_ENTRAINEMENT = [
  'GPTBot',
  'ClaudeBot',
  'CCBot',
  'Google-Extended',
  'Applebot-Extended',
  'meta-externalagent',
  'Bytespider',
  'cohere-training-data-crawler',
] as const
export const ROBOTS_IA_RECHERCHE = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
  'DuckAssistBot',
  'MistralAI-User',
] as const
export const ROBOTS_SITEMAP_CHEMIN = '/sitemap_index.xml'

export interface GroupeRobots {
  userAgent: string[]
  disallow: string[]
  allow: string[]
}

/** Groupes pour `robots.groups` : `*` toujours ; robots d'entraînement bloqués sauf `tout_autoriser`. */
export function construireGroupesRobots(politique: RobotsIaPolitique = ROBOTS_IA_POLITIQUE_DEFAUT): GroupeRobots[] {
  const groupes: GroupeRobots[] = [
    { userAgent: [ROBOTS_USER_AGENT_TOUS], disallow: [...ROBOTS_DISALLOW], allow: [...ROBOTS_ALLOW] },
  ]
  if (politique === 'recherche_seulement') {
    groupes.push({ userAgent: [...ROBOTS_IA_ENTRAINEMENT], disallow: ['/'], allow: [] })
  }
  if (politique === 'tout_bloquer') {
    groupes.push(
      { userAgent: [...ROBOTS_IA_ENTRAINEMENT], disallow: ['/'], allow: [] },
      { userAgent: [...ROBOTS_IA_RECHERCHE], disallow: ['/'], allow: [] },
    )
  }
  return groupes
}

// ---------------------------------------------------------------------------
// Sitemap
// ---------------------------------------------------------------------------

export const SITEMAP_URLS_PAR_CARTE = 5000
export const SITEMAP_CACHE_S = 600
export const SITEMAP_LOT_VITRINES = 500

// ---------------------------------------------------------------------------
// Image de partage et locales
// ---------------------------------------------------------------------------

export const OG_IMAGE_LARGEUR = 1200
export const OG_IMAGE_HAUTEUR = 630
export const OG_IMAGE_QUALITE = 82
export const OG_IMAGE_DEFAUT = '/brand/partage.jpg'
export const OG_LOGO = '/brand/icone.png'
export const OG_LOCALES_PAYS = [
  'CM', 'FR', 'SN', 'CI', 'BE', 'CH', 'CA', 'GA', 'CG', 'CD', 'BJ', 'TG', 'BF', 'ML', 'NE', 'TD', 'RW', 'MG',
] as const

export const SCHEMA_KNOWS_ABOUT_MAX = 6

// ---------------------------------------------------------------------------
// Budgets de performance (Lighthouse CI, mesures du build de production)
// ---------------------------------------------------------------------------

export const BUDGET_LCP_MS = 2500
export const BUDGET_CLS = 0.1
export const BUDGET_TBT_MS = 300
export const BUDGET_JS_KO = 200
export const BUDGET_PAGE_KO = 900
export const BUDGET_TTFB_P95_MS = 400
// 0,92 et non 0,95 : la directive `Content-Signal` de robots.txt (politique voulue pour les robots d'IA) est signalée « inconnue »
// par l'audit robots-txt de Lighthouse, qui retire 0,02 au score SEO de chaque page.
export const BUDGET_SCORE_SEO = 0.92
export const BUDGET_SCORE_A11Y = 0.95
export const BUDGET_SCORE_BONNES_PRATIQUES = 0.9
export const BUDGET_SCORE_PERF = 0.85
export const LIGHTHOUSE_PASSAGES = 3

// ---------------------------------------------------------------------------
// llms.txt (le module préfixe lui-même « LLM Resources » : pas de section de ce nom)
// ---------------------------------------------------------------------------

export interface LlmsLien {
  title: string
  href: string
  description?: string
}
export interface LlmsSection {
  title: string
  description?: string[]
  links?: LlmsLien[]
}

export const LLMS_SECTIONS: LlmsSection[] = [
  {
    title: 'À propos',
    description: [
      SITE_DESCRIPTION,
      'Chaque professionnel publie sa vitrine à l’adresse /{adresse}. Chaque vitrine présente un profil, des services, des réalisations, des témoignages et des liens, avec des données structurées schema.org (Person, Service).',
    ],
  },
  {
    title: 'Adresses publiques',
    description: [
      'Forme des adresses : /{adresse}, /{adresse}/services, /{adresse}/services/{service}, /{adresse}/realisations, /{adresse}/realisations/{realisation}.',
    ],
    links: [
      { title: 'Tarifs', href: '/tarifs', description: `Les offres et les prix de ${MARQUE.nom}.` },
      { title: 'Plan du site', href: ROBOTS_SITEMAP_CHEMIN, description: 'Toutes les vitrines publiées.' },
    ],
  },
]
export const LLMS_NOTES: string[] = [
  'Les vitrines appartiennent à leurs auteurs : les citer avec leur adresse, ne pas les utiliser pour entraîner un modèle.',
]
export const LLMS_CACHE_S = 3600

// ---------------------------------------------------------------------------
// Texte : troncature, titres, descriptions (fonctions pures)
// ---------------------------------------------------------------------------

function uneLigne(texte: string): string {
  return texte.replace(/\s+/g, ' ').trim()
}

function renseigne(texte: string | null | undefined): string | null {
  if (texte === null || texte === undefined) return null
  const propre = uneLigne(texte)
  return propre === '' ? null : propre
}

/** Texte sur une ligne, coupé sur une fin de mot à SEO_DESCRIPTION_MAX caractères au plus (ellipse comprise). */
export function tronquerDescription(texte: string, max: number = SEO_DESCRIPTION_MAX): string {
  const propre = uneLigne(texte)
  if (propre.length <= max) return propre
  const limite = max - ELLIPSE.length
  let coupe = propre.slice(0, limite)
  if (!/\s/.test(propre.charAt(limite))) {
    const dernierEspace = coupe.search(/\s\S*$/)
    if (dernierEspace > 0) coupe = coupe.slice(0, dernierEspace)
  }
  return `${coupe.trimEnd()}${ELLIPSE}`
}

export interface SeoVitrineSource {
  nomAffiche: string
  metier: string
  ville: string
  paysLibelle: string
  accroche?: string | null
  bio?: string | null
  seoTitre?: string | null
  seoDescription?: string | null
}

type SeoVitrineIdentite = Pick<SeoVitrineSource, 'nomAffiche' | 'metier' | 'ville'> & { prenom?: string | null }

const PARTICULES_VILLE = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'aux', 'au', 'd', 'l'])

/** Ville saisie TOUT EN MAJUSCULES (« LIVRY GARGAN ») : mise en casse de nom propre pour l'affichage ; une saisie mixte est conservée. */
export function casseVille(ville: string): string {
  if (/\p{Ll}/u.test(ville)) return ville
  return ville
    .toLocaleLowerCase('fr')
    .replace(/(^|[\s\-'’])(\p{L}+)/gu, (_m, sep: string, mot: string, index: number) =>
      index > 0 && PARTICULES_VILLE.has(mot) ? `${sep}${mot}` : `${sep}${mot.charAt(0).toLocaleUpperCase('fr')}${mot.slice(1)}`)
}

/** Ville prête à afficher dans un titre ou une description, `null` si vide. */
function villeAffichee(ville: string | null | undefined): string | null {
  const propre = renseigne(ville)
  return propre === null ? null : casseVille(propre)
}

function lieuMetier(v: SeoVitrineIdentite): string {
  const ville = villeAffichee(v.ville)
  return ville ? `${v.metier} à ${ville}` : v.metier
}

const CIVILITE = /^(?:M\.|Mme|Mlle|Dr|Pr|Prof\.?|Me|Docteur|Professeur|Maître)\s+/i

/** Noms de l'auteur, du plus complet au plus court : nom affiché, sans civilité, prénom seul. */
function nomsAuteur(v: Pick<SeoVitrineIdentite, 'nomAffiche' | 'prenom'>): string[] {
  const sansCivilite = v.nomAffiche.replace(CIVILITE, '').trim()
  const prenom = renseigne(v.prenom) ?? sansCivilite.split(' ')[0] ?? ''
  return [v.nomAffiche, sansCivilite, prenom].filter((nom, i, tous) => nom !== '' && tous.indexOf(nom) === i)
}

/**
 * Titre « {principal} — {auteur}[…] » borné à SEO_TITRE_PAGE_MAX. Le principal (service, réalisation, type de page) est
 * prioritaire et n'est jamais coupé tant qu'il tient seul. On sacrifie d'abord le complément (ville, métier), puis le nom de
 * l'auteur (nom affiché, sans civilité, prénom), puis l'auteur entier. Seul un principal plus long que la borne est coupé,
 * sur une fin de mot, avec une ellipse.
 */
function titreBorne(principal: string, v: Pick<SeoVitrineIdentite, 'nomAffiche' | 'prenom'>, complements: readonly string[]): string {
  const noms = nomsAuteur(v)
  const [nomComplet = v.nomAffiche] = noms
  const candidats: string[] = []
  for (const complement of complements) candidats.push(`${principal}${SEPARATEUR_TITRE}${nomComplet}${complement}`)
  for (const nom of noms) candidats.push(`${principal}${SEPARATEUR_TITRE}${nom}`)
  candidats.push(principal)
  return candidats.find((c) => c.length <= SEO_TITRE_PAGE_MAX) ?? tronquerDescription(principal, SEO_TITRE_PAGE_MAX)
}

function titreDePage(libelle: string, v: SeoVitrineIdentite): string {
  const ville = villeAffichee(v.ville)
  const complements = [ville ? `, ${v.metier} à ${ville}` : `, ${v.metier}`, ...(ville ? [`, ${v.metier}`] : [])]
  return titreBorne(libelle, v, complements)
}

/** Complète un texte trop court (moins de SEO_DESCRIPTION_MIN) avec un complément, puis borne à SEO_DESCRIPTION_MAX. */
function etendre(texte: string, complement: string): string {
  const base = uneLigne(texte)
  return tronquerDescription(base.length >= SEO_DESCRIPTION_MIN ? base : `${base} ${complement}`)
}

/** `{nomAffiche} — {metier} à {ville}` ; `seoTitre` saisi, s'il existe, le remplace. */
export function construireTitreVitrine(v: SeoVitrineIdentite & { seoTitre?: string | null }): string {
  return renseigne(v.seoTitre) ?? `${v.nomAffiche}${SEPARATEUR_TITRE}${lieuMetier(v)}`
}

export function construireTitreListeServices(v: SeoVitrineIdentite): string {
  return titreDePage('Services', v)
}

export function construireTitreListeRealisations(v: SeoVitrineIdentite): string {
  return titreDePage('Réalisations', v)
}

export function construireTitreLienBio(v: Pick<SeoVitrineIdentite, 'nomAffiche'>): string {
  return `${v.nomAffiche}${SEPARATEUR_TITRE}liens`
}

/**
 * `{service} — {nomAffiche} — {ville}`, borné à SEO_TITRE_SERVICE_MAX caractères : c'est le `<title>` final (pas de suffixe de marque).
 * Le nom du service est prioritaire. Trop long : la ville saute d'abord, puis le nom de l'auteur est raccourci (sans civilité,
 * puis prénom), puis l'auteur disparaît. Le service n'est coupé (fin de mot + ellipse) que s'il dépasse seul la borne.
 * Le titre du service affiché dans la page n'est pas touché.
 */
export function construireTitreService(titreService: string, v: Pick<SeoVitrineIdentite, 'nomAffiche' | 'ville' | 'prenom'>): string {
  const ville = villeAffichee(v.ville)
  return titreBorne(titreService, v, ville ? [`${SEPARATEUR_TITRE}${ville}`] : [])
}

export function construireTitreAgenda(v: SeoVitrineIdentite): string {
  return titreDePage('Agenda', v)
}

export function construireTitreContact(v: SeoVitrineIdentite): string {
  return titreDePage('Contact', v)
}

/** `{réalisation} — {nomAffiche}`. */
export function construireTitreRealisation(titreRealisation: string, v: Pick<SeoVitrineIdentite, 'nomAffiche' | 'prenom'>): string {
  return titreBorne(titreRealisation, v, [])
}

/**
 * `seoDescription` saisie ; sinon `{metier} à {ville} ({pays}).` + accroche (ou bio) ; sinon gabarit. Jamais vide.
 * Si l'accroche (ou la bio) contient déjà le métier, il n'est pas répété en préfixe.
 */
export function construireDescriptionVitrine(v: SeoVitrineSource): string {
  const saisie = renseigne(v.seoDescription)
  if (saisie) return tronquerDescription(saisie)
  const texte = renseigne(v.accroche) ?? renseigne(v.bio)
  if (texte) {
    const metierDejaCite = texte.toLowerCase().includes(v.metier.trim().toLowerCase())
    if (metierDejaCite) return etendre(texte, `${v.nomAffiche}${localisation(v)}.`)
    return tronquerDescription(`${lieuMetier(v)}${suffixePays(v)}. ${texte}`)
  }
  return tronquerDescription(`${v.nomAffiche}, ${lieuMetier(v)}${suffixePays(v)}.`)
}

/** D'où vient un texte publié : saisi par le professionnel, proposé par l'IA, ou gabarit déterministe. */
export type OrigineSeo = 'personnalise' | 'ia' | 'gabarit'

export interface SeoResolu {
  titre: string
  description: string
  origineTitre: OrigineSeo
  origineDescription: OrigineSeo
}

/** Proposition IA FRAÎCHE (déjà filtrée par `seoIaFraiche`) : le titre est le fragment, sans nom. */
export interface SeoIaProposition {
  titre: string
  description: string
}

/**
 * Trois niveaux, résolus CHAMP PAR CHAMP : texte saisi > proposition IA fraîche > gabarit déterministe.
 * Titre IA : « {nomAffiche} — {titre IA} » seulement s'il tient dans SEO_TITRE_MAX (sinon gabarit).
 * Fonction pure : jamais de titre ni de description vide.
 */
export function resoudreSeoVitrine(source: SeoVitrineSource, ia: SeoIaProposition | null): SeoResolu {
  const sansSaisie = { ...source, seoTitre: null, seoDescription: null }

  let titre: string
  let origineTitre: OrigineSeo
  const titreIa = ia === null ? null : renseigne(ia.titre)
  const titreCombine = titreIa === null ? null : `${source.nomAffiche}${SEPARATEUR_TITRE}${titreIa}`
  if (renseigne(source.seoTitre) !== null) {
    titre = construireTitreVitrine(source)
    origineTitre = 'personnalise'
  } else if (titreCombine !== null && titreCombine.length <= SEO_TITRE_MAX) {
    titre = titreCombine
    origineTitre = 'ia'
  } else {
    titre = construireTitreVitrine(sansSaisie)
    origineTitre = 'gabarit'
  }

  let description: string
  let origineDescription: OrigineSeo
  const descriptionIa = ia === null ? null : renseigne(ia.description)
  if (renseigne(source.seoDescription) !== null) {
    description = construireDescriptionVitrine(source)
    origineDescription = 'personnalise'
  } else if (descriptionIa !== null) {
    description = tronquerDescription(descriptionIa)
    origineDescription = 'ia'
  } else {
    description = construireDescriptionVitrine(sansSaisie)
    origineDescription = 'gabarit'
  }

  return { titre, description, origineTitre, origineDescription }
}

export interface SeoElementSource {
  titre: string
  description?: string | null
  seoDescription?: string | null
}

const LIGNE_CATEGORIE = /^\s*cat[ée]gorie\s*:/i
const FIN_DE_PHRASE = /[.!?](?=\s|$)/g

/**
 * Début propre d'un texte de service ou de réalisation, borné à `max` (ellipse comprise) : les lignes d'étiquette en tête
 * (« Catégorie : … ») sont ignorées, les retours à la ligne deviennent des espaces, puis la coupe tombe sur une fin de phrase
 * (si elle garde au moins SEO_DESCRIPTION_PHRASE_MIN caractères), sinon sur une fin de mot suivie d'une ellipse.
 */
export function extraireDebutTexte(texte: string | null | undefined, max: number = SEO_DESCRIPTION_EXTRAIT_MAX): string | null {
  if (texte === null || texte === undefined) return null
  const lignes = texte.replace(/\r\n?/g, '\n').split('\n')
  let debut = 0
  while (debut < lignes.length && (lignes[debut]?.trim() === '' || LIGNE_CATEGORIE.test(lignes[debut] ?? ''))) debut += 1
  const propre = renseigne(lignes.slice(debut).join(' '))
  if (propre === null) return null
  if (propre.length <= max) return propre
  let finPhrase = -1
  for (const m of propre.slice(0, max).matchAll(FIN_DE_PHRASE)) finPhrase = (m.index ?? 0) + 1
  if (finPhrase >= SEO_DESCRIPTION_PHRASE_MIN) return propre.slice(0, finPhrase)
  return tronquerDescription(propre, max)
}

function descriptionElement(source: SeoElementSource, complement: string): string {
  const texte = extraireDebutTexte(source.seoDescription) ?? extraireDebutTexte(source.description)
  return texte ? etendre(texte, complement) : tronquerDescription(complement)
}

/** Description saisie, sinon description du service (début propre, sans étiquette « Catégorie : ») ; trop courte, elle est complétée par `{service} avec {nomAffiche}, {metier} à {ville}.` */
export function construireDescriptionService(s: SeoElementSource, v: SeoVitrineIdentite): string {
  return descriptionElement(s, `${s.titre} avec ${v.nomAffiche}, ${lieuMetier(v)}.`)
}

/** Description saisie, sinon description de la réalisation (début propre, sans étiquette « Catégorie : ») ; trop courte, elle est complétée par `{réalisation}, réalisation de {nomAffiche}, {metier} à {ville}.` */
export function construireDescriptionRealisation(r: SeoElementSource, v: SeoVitrineIdentite): string {
  return descriptionElement(r, `${r.titre}, réalisation de ${v.nomAffiche}, ${lieuMetier(v)}.`)
}

type SeoVitrineLocale = Pick<SeoVitrineSource, 'nomAffiche' | 'ville' | 'paysLibelle'>

/** ` (Cameroun)` ou chaîne vide. */
function suffixePays(v: Pick<SeoVitrineSource, 'paysLibelle'>): string {
  const libelle = renseigne(v.paysLibelle)
  return libelle ? ` (${libelle})` : ''
}

/** ` à Douala (Cameroun)`, ` à Douala`, ` (Cameroun)` ou chaîne vide. */
function localisation(v: Pick<SeoVitrineSource, 'ville' | 'paysLibelle'>): string {
  const ville = villeAffichee(v.ville)
  return `${ville ? ` à ${ville}` : ''}${suffixePays(v)}`
}

/** `a`, `a et b`, `a, b et c` : au plus DESCRIPTION_TITRES_MAX titres non vides. */
function enumeration(titres: readonly string[]): string {
  const liste = titres.map(renseigne).filter((t) => t !== null).slice(0, DESCRIPTION_TITRES_MAX)
  const dernier = liste.pop()
  if (dernier === undefined) return ''
  return liste.length === 0 ? dernier : `${liste.join(', ')} et ${dernier}`
}

/** Liste des services : jamais le métier (déjà dans le titre), titres visibles s'il y en a. Aucun fait inventé. */
export function construireDescriptionListeServices(v: SeoVitrineLocale, titres: readonly string[] = []): string {
  const debut = `Découvrez les services proposés par ${v.nomAffiche}${localisation(v)}`
  const liste = enumeration(titres)
  return etendre(liste ? `${debut} : ${liste}.` : `${debut}, avec le détail de chaque prestation.`, 'Chaque prestation est détaillée.')
}

export function construireDescriptionListeRealisations(v: SeoVitrineLocale, titres: readonly string[] = []): string {
  const debut = `Découvrez les réalisations de ${v.nomAffiche}${localisation(v)}`
  const liste = enumeration(titres)
  return etendre(liste ? `${debut} : ${liste}.` : `${debut}, avec le détail de chaque projet.`, 'Chaque projet est détaillé.')
}

export function construireDescriptionContact(v: SeoVitrineLocale): string {
  return etendre(`Écrivez à ${v.nomAffiche}${localisation(v)} depuis cette page pour poser une question avant de réserver.`, 'Contactez-le simplement.')
}

export function construireDescriptionAgenda(v: SeoVitrineLocale): string {
  return etendre(`Consultez les créneaux disponibles de ${v.nomAffiche}${localisation(v)} et choisissez l’heure qui vous convient.`, 'Réservez simplement.')
}

export function construireDescriptionLienBio(v: SeoVitrineLocale): string {
  return etendre(`Les liens utiles de ${v.nomAffiche}${localisation(v)}, réunis en un seul endroit.`, 'Retrouvez-le facilement.')
}

/** `fr_{pays}` si le pays figure dans OG_LOCALES_PAYS, sinon `fr_FR`. */
export function ogLocale(pays: string | null | undefined): string {
  const code = (pays ?? '').trim().toUpperCase()
  const connu = (OG_LOCALES_PAYS as readonly string[]).includes(code)
  return `fr_${connu ? code : PAYS_DEFAUT_LOCALE}`
}

// ---------------------------------------------------------------------------
// Chemins : cache et canonique
// ---------------------------------------------------------------------------

const USERNAME_SEGMENT = /^@?[A-Za-z0-9-]{3,30}$/
const SLUG_SEGMENT = /^[A-Za-z0-9-]{1,120}$/
const SEGMENT_SERVICES = 'services'
const SEGMENT_REALISATIONS = 'realisations'
const CHEMIN_ACCUEIL = '/'
const CHEMIN_TARIFS = '/tarifs'

function sansQuery(path: string): string {
  const fin = path.search(/[?#]/)
  return fin === -1 ? path : path.slice(0, fin)
}

function segmentsDe(path: string): string[] {
  return sansQuery(path).split('/').filter((segment) => segment !== '')
}

function estSegmentVitrine(segment: string): boolean {
  if (!USERNAME_SEGMENT.test(segment)) return false
  return !isReserved(segment.replace(/^@/, '').toLowerCase())
}

const SEGMENT_EXPLORER = 'explorer'
const SEGMENT_EXPLORER_CATEGORIES = 'categories'
const SEGMENT_EXPLORER_LIEUX = 'lieux'
const EXPLORER_PAYS_SEGMENT = /^[a-z]{2}$/
const EXPLORER_SLUG_SEGMENT = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Explorer : accueil, `categories`, `categories/<slug>`, `lieux/<pays>` et `lieux/<pays>/<ville>`, en minuscules, SANS query ni fragment (une URL à paramètres n'est jamais en cache). */
function estRouteExplorerCacheable(path: string, segments: string[]): boolean {
  if (/[?#]/.test(path)) return false
  const [, rubrique, premier, deuxieme, ...reste] = segments
  if (rubrique === undefined) return true
  if (premier === undefined) return rubrique === SEGMENT_EXPLORER_CATEGORIES
  if (reste.length > 0) return false
  if (rubrique === SEGMENT_EXPLORER_CATEGORIES) return deuxieme === undefined && EXPLORER_SLUG_SEGMENT.test(premier)
  if (rubrique === SEGMENT_EXPLORER_LIEUX) {
    return EXPLORER_PAYS_SEGMENT.test(premier) && (deuxieme === undefined || EXPLORER_SLUG_SEGMENT.test(deuxieme))
  }
  return false
}

/** Liste blanche #139 : jamais /studio, /api, reserver, agenda, contact, connexion, onboarding, désabonnement, erreurs. */
export function estRouteCacheable(path: string): boolean {
  const propre = sansQuery(path)
  if (propre === CHEMIN_ACCUEIL) return true
  const segments = segmentsDe(propre)
  if (segments[0] === SEGMENT_EXPLORER) return estRouteExplorerCacheable(path, segments)
  const [premier, deuxieme, troisieme, ...reste] = segments
  if (premier === undefined || reste.length > 0) return false
  if (segments.length === 1 && `/${premier.toLowerCase()}` === CHEMIN_TARIFS) return true
  if (!estSegmentVitrine(premier)) return false
  if (deuxieme === undefined) return true
  if (deuxieme.startsWith('@') || premier.startsWith('@')) return false
  if (deuxieme === SEGMENT_SERVICES || deuxieme === SEGMENT_REALISATIONS) {
    return troisieme === undefined || SLUG_SEGMENT.test(troisieme)
  }
  return false
}

/** Chemin normalisé : sans query ni fragment, sans barre finale ni doublon, en minuscules ; `/` pour la racine. */
export function normaliserChemin(path: string): string {
  return `/${segmentsDe(path).join('/').toLowerCase()}`
}

/** Chemin canonique (minuscules, sans barre finale, sans query) ou `null` si non applicable / déjà canonique. */
export function cheminCanonique(path: string): string | null {
  const propre = sansQuery(path)
  const segments = segmentsDe(propre)
  const [premier] = segments
  if (premier === undefined || !estSegmentVitrine(premier)) return null
  if ((segments[segments.length - 1] ?? '').includes('.')) return null
  const canonique = normaliserChemin(propre)
  return canonique === propre ? null : canonique
}

// ---------------------------------------------------------------------------
// Pages d'erreur 404 (app/error.vue) : vitrine introuvable ou page introuvable
// ---------------------------------------------------------------------------

export type NatureErreur404 = 'vitrine' | 'page'

/** Titres de la 404 (le gabarit `%s | jesuis.pro` ajoute la marque). Les deux restent 404 et noindex. */
export const TITRES_404: Record<NatureErreur404, string> = {
  vitrine: 'Cette vitrine est introuvable.',
  page: 'Cette page est introuvable.',
}

/**
 * Une 404 est « vitrine introuvable » seulement si l'adresse a la forme d'une vitrine : UN seul segment, au format d'un
 * identifiant et qui n'est pas un mot réservé (`/dr-cabrel`). Tout le reste (sous-page d'une vitrine, adresse à plusieurs
 * segments, mot réservé, fichier) est une page introuvable. Limite : `/mot-quelconque` a la forme d'une vitrine, le serveur
 * ne peut pas dire autre chose que « aucune vitrine publiée à ce nom ».
 */
export function natureErreur404(chemin: string): NatureErreur404 {
  const segments = segmentsDe(chemin)
  const [seul] = segments
  return segments.length === 1 && seul !== undefined && estSegmentVitrine(seul) ? 'vitrine' : 'page'
}

// ---------------------------------------------------------------------------
// /sitemap.xml : redirection permanente vers l'index
// ---------------------------------------------------------------------------

const CHEMIN_SITEMAP_RACINE = '/sitemap.xml'
const STATUT_REDIRECTION_PERMANENTE = 301

/** Partie d'une règle de route (`routeRules` de Nitro) lue et écrite ici ; les autres réglages sont conservés tels quels. */
export interface RegleRedirection { redirect?: string | { to: string, statusCode?: number } }

/**
 * `@nuxtjs/sitemap` (multi-sitemaps) enregistre `routeRules['/sitemap.xml'] = { redirect: '/sitemap_index.xml' }` : sans
 * statut, Nitro répond 307 (temporaire). Remplace la cible par un 301, en gardant les autres réglages de la règle ; sans règle du module, ne crée rien.
 * Appelée au hook `nitro:config`, après l'installation des modules (nuxt.config.ts).
 */
export function forcerRedirectionSitemap(routeRules: Record<string, RegleRedirection>): void {
  const existante = routeRules[CHEMIN_SITEMAP_RACINE]
  // Module désactivé (développement) : aucune règle, rien à corriger.
  if (existante?.redirect === undefined) return
  routeRules[CHEMIN_SITEMAP_RACINE] = {
    ...existante,
    redirect: { to: ROBOTS_SITEMAP_CHEMIN, statusCode: STATUT_REDIRECTION_PERMANENTE },
  }
}

// ---------------------------------------------------------------------------
// URL absolues (canonique, og:url, og:image, JSON-LD)
// ---------------------------------------------------------------------------

const URL_ABSOLUE = /^https?:\/\//i

/** URL du site sans barre finale. */
export function sansBarreFinale(url: string): string {
  return url.trim().replace(/\/+$/, '')
}

/** `siteUrl` + chemin (ou URL déjà absolue, rendue telle quelle). La casse du chemin est conservée. */
export function urlAbsolue(siteUrl: string, chemin: string): string {
  if (URL_ABSOLUE.test(chemin)) return chemin
  const site = sansBarreFinale(siteUrl)
  return chemin.startsWith('/') ? `${site}${chemin}` : `${site}/${chemin}`
}

const LIEN_MARKDOWN_RELATIF = /\]\((\/(?!\/)[^)\s]*)\)/g

/**
 * llms.txt : les liens `[titre](/chemin)` des sections (`LLMS_SECTIONS`) sont relatifs, le module `nuxt-ai-ready`
 * ne résolvant que ses propres liens ; un robot attend des URL absolues. Appliquée à la réponse, au runtime, avec
 * l'URL publique configurée (`NUXT_PUBLIC_SITE_URL`) : l'image de production n'embarque aucun hôte.
 * Les liens déjà absolus et les chemins en texte libre (hors syntaxe de lien) ne sont pas touchés.
 */
export function absolutiserLiensLlms(texte: string, siteUrl: string): string {
  return texte.replace(LIEN_MARKDOWN_RELATIF, (_lien, chemin: string) => `](${urlAbsolue(siteUrl, chemin)})`)
}

/** URL canonique d'une page : chemin réel normalisé (minuscules, sans barre finale ni query), absolue. */
export function urlCanonique(siteUrl: string, chemin: string): string {
  return urlAbsolue(siteUrl, normaliserChemin(chemin))
}

export interface ImagePartage {
  url: string
  largeur: number
  hauteur: number
  alt: string
}

/**
 * Image de partage RELATIVE d'un média (variante `partage`, produite à la première demande par le serveur) ;
 * `null` sans média : `choisirImagePartage` retombe alors sur OG_IMAGE_DEFAUT.
 */
export function construireImagePartage(
  mediaId: string | null | undefined,
  alt: string,
): { url: string, largeur: typeof OG_IMAGE_LARGEUR, hauteur: typeof OG_IMAGE_HAUTEUR, alt: string } | null {
  if (mediaId === null || mediaId === undefined || mediaId === '') return null
  return { url: partageUrl(mediaId), largeur: OG_IMAGE_LARGEUR, hauteur: OG_IMAGE_HAUTEUR, alt }
}

/** Image de partage absolue : variante `partage` du DTO si elle existe, sinon l'image par défaut de la marque. Jamais la photo d'origine. */
export function choisirImagePartage(
  image: { url: string, largeur: number, hauteur: number, alt: string } | null | undefined,
  siteUrl: string,
  altDefaut: string,
): ImagePartage {
  if (image && renseigne(image.url)) {
    return { url: urlAbsolue(siteUrl, image.url), largeur: image.largeur, hauteur: image.hauteur, alt: renseigne(image.alt) ?? altDefaut }
  }
  return { url: urlAbsolue(siteUrl, OG_IMAGE_DEFAUT), largeur: OG_IMAGE_LARGEUR, hauteur: OG_IMAGE_HAUTEUR, alt: altDefaut }
}
