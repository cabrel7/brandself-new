// Anciennes adresses de l'ANCIEN site hébergé sur ce domaine (2018-2022, blog WordPress) encore présentes dans l'index
// de certains moteurs : elles répondent 410 Gone (disparition plus rapide qu'un 404). Fonction pure, testée ;
// le middleware `server/middleware/01-ancien-site.ts` n'est qu'un branchement HTTP.
// Contrainte : ne jamais gêner une vraie vitrine (username `tag`, `category`, `feed`…) ni une route de l'application.

/** Sous-pages réelles d'une vitrine (app/pages/[username]/**) : un 2e segment de cette liste désigne une vitrine. */
export const SOUS_PAGES_VITRINE: readonly string[] = [
  'services', 'realisations', 'temoignages', 'agenda', 'contact', 'reserver', 'lien-bio', 'liens',
]

/** Préfixes d'un ancien blog WordPress (comparés en minuscules). */
const PREFIXES_ANCIEN_BLOG: readonly string[] = [
  'tag', 'category', 'author', 'wp-content', 'wp-includes', 'wp-json', 'wp-admin',
]

/** Préfixe de l'ancien site dont la casse EXACTE est seule retenue : `/type2` (minuscules) peut être une vitrine. */
const PREFIXE_ANCIEN_SITE_SENSIBLE_CASSE = 'Type2'

/** Fichiers à la racine qui ne sont jamais un username (le point est interdit dans un username). */
const FICHIERS_ANCIEN_SITE: readonly string[] = ['xmlrpc.php']

/**
 * Routes de l'APPLICATION et fichiers du serveur : jamais d'ancien site, quel que soit le reste du chemin (un `410` sur
 * `/api/…/feed`, `/medias/…`, `/studio/…` serait pris pour une vraie réponse). Un segment commençant par `_` ou `.`
 * (`_nuxt`, `_ipx`, `_fonts`, `__sitemap__`, `.well-known`) est aussi protégé. `blog` n'y figure pas : c'est l'ancien site.
 */
const PREFIXES_APPLICATION: readonly string[] = [
  'api', 'studio', 'admin', 'mcp', 'medias', 'brand', 'landing', 'connexion', 'onboarding', 'desabonnement', 'tarifs', 'l',
  'sitemap', 'sitemap.xml', 'robots.txt', 'llms.txt', 'sw.js', 'manifest.json', 'favicon.ico',
]

function estRouteApplication(premier: string): boolean {
  const minuscule = premier.toLowerCase()
  return minuscule.startsWith('_') || minuscule.startsWith('.') || PREFIXES_APPLICATION.includes(minuscule)
}

const SEGMENT_FLUX = 'feed'
/** `/<vitrine>/<liste>/feed` : le dernier segment peut être le slug réel d'un service ou d'une réalisation. */
const LISTES_A_SLUG: readonly string[] = ['services', 'realisations']
const NB_SEGMENTS_DETAIL = 3

function decoder(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/**
 * Vrai si le chemin (sans query) appartient à l'ancien site et ne correspond à AUCUNE page réelle.
 * - `/<x>/feed` : flux de l'ancien blog ; une vitrine n'a pas de flux. Jamais `/feed` seul (vitrine « feed ») ni
 *   `/<vitrine>/services/feed` (service dont le slug est « feed »).
 * - `/tag/…`, `/category/…`, `/author/…`, `/wp-*` : seulement si un 2e segment existe ET n'est pas une sous-page de
 *   vitrine ; `/tag`, `/tag/services`, `/tag/realisations/xyz` restent ceux d'une vitrine dont le username est `tag`.
 * - `/Type2/…` (casse exacte de l'ancien site) avec la même réserve ; `/type2/…` reste une vitrine possible.
 * - `/xmlrpc.php`.
 * - Jamais une route de l'application (`/api`, `/studio`, `/admin`, `/mcp`, `/medias`, `/_nuxt`, `/.well-known`, sitemap, robots…).
 */
export function estAncienneAdresse(chemin: string): boolean {
  const interrogation = chemin.indexOf('?')
  const propre = interrogation === -1 ? chemin : chemin.slice(0, interrogation)
  const segments = propre.split('/').filter((s) => s.length > 0).map(decoder)
  const [premier, deuxieme] = segments
  if (premier === undefined) return false
  if (estRouteApplication(premier)) return false

  if (segments.length === 1) return FICHIERS_ANCIEN_SITE.includes(premier.toLowerCase())

  const dernier = (segments[segments.length - 1] ?? '').toLowerCase()
  if (dernier === SEGMENT_FLUX) {
    const slugPossible = segments.length === NB_SEGMENTS_DETAIL && LISTES_A_SLUG.includes((deuxieme ?? '').toLowerCase())
    return !slugPossible
  }

  const sousPageVitrine = SOUS_PAGES_VITRINE.includes((deuxieme ?? '').toLowerCase())
  if (sousPageVitrine) return false
  return PREFIXES_ANCIEN_BLOG.includes(premier.toLowerCase()) || premier === PREFIXE_ANCIEN_SITE_SENSIBLE_CASSE
}
