// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite'
import { explorerPublicDepuis, loadDrapeauxPublics, loadSiteConfig } from './shared/env'
import { MARQUE } from './shared/brand'
import {
  LLMS_NOTES,
  LLMS_SECTIONS,
  NOINDEX_ROUTES,
  OG_LOGO,
  ROBOTS_IA_POLITIQUE_DEFAUT,
  SITE_DESCRIPTION,
  SITEMAP_CACHE_S,
  SITEMAP_URLS_PAR_CARTE,
  construireGroupesRobots,
  forcerRedirectionSitemap,
} from './shared/seo'

// Validation de l'environnement dès le chargement de la configuration :
// `pnpm dev` / `pnpm build` échouent immédiatement si une variable manque.
const { googleActif, boiteOtpDev, paiementEnLigne, adminHost } = loadDrapeauxPublics(process.env, process.argv)
const siteConfig = loadSiteConfig(process.env, process.argv)
const explorerPublic = explorerPublicDepuis(process.env)

// S12 (#149) : une directive par route, appliquée en meta et en `X-Robots-Tag` (routeRules.robots).
const reglesNoindex = Object.fromEntries(
  Object.entries(NOINDEX_ROUTES).map(([route, directive]) => [route, { robots: directive }]),
)

// Couleur de fond de l'application, posée dans le HTML initial (avant toute feuille de style) pour supprimer le flash
// noir/blanc au démarrage. Copie de `--fond` (`:root`) dans app/assets/css/main.css, comme `background_color` et
// `theme_color` de public/manifest.json : tests/unit/pwa-demarrage.test.ts vérifie les trois contre main.css.
const COULEUR_FOND = '#FBF7F0'

export default defineNuxtConfig({
  // `nuxt-phosphor-icons` (doublon de @nuxt/icon, aucun usage, auto-import
  // `getIconList` jamais résolu) est retiré : il ralentissait le démarrage de `pnpm dev`.
  // 2026-11-17 (S13-A L7) : `dayjs-nuxt` est retiré (aucun `useDayjs`/`$dayjs` dans le code) : son plugin global
  // embarquait dayjs et 3 extensions dans l'entrée client.
  modules: ['@nuxt/eslint', '@nuxt/fonts', '@nuxtjs/better-auth', '@nuxtjs/seo', '@nuxt/image', '@nuxt/icon/module', '@vueuse/nuxt/module', '@nuxt/ui', 'nuxt-qrcode'],
  css: ['~/assets/css/main.css', '~/assets/css/transitions.css'],
  // Écran de démarrage des routes rendues côté navigateur (`ssr: false` : studio, onboarding, administration) :
  // Nuxt ne le sert qu'avec le HTML vide de ces routes, jamais sur les pages rendues côté serveur.
  spaLoadingTemplate: 'spa-loading-template.html',
  // Pas de mode sombre en v1 : évite la classe `dark` selon la préférence système.
  // 2026-11-17 (S13-A L5) : `componentDetection` ne génère que les thèmes des composants `U*` réellement utilisés
  // (au lieu de ~120) et `theme.colors` ne garde que les couleurs employées : `primary`, `error` (boutons, champs)
  // et `success` (toasts du studio et de l'administration). `neutral` est toujours ajouté par @nuxt/ui.
  ui: {
    colorMode: false,
    experimental: { componentDetection: true },
    theme: { colors: ['primary', 'error', 'success'] },
  },
  vite: {
    plugins: [tailwindcss()],
    // 2026-11-17 (S13-A L7) : `dayjs` retiré de cette liste avec `dayjs-nuxt` (plus aucun module ne l'importe).
    //
    // `useSortable` / `sortablejs` ne sont importés que par le studio (ssr: false) :
    // sans pré-bundling, Vite les découvre à la première visite du studio, relance
    // l'optimisation et recharge la page (« new dependencies optimized »).
    optimizeDeps: { include: ['sortablejs', '@vueuse/integrations/useSortable'] },
    server: {
      // Dossiers sans rapport avec le graphe de l'application : inutile de les surveiller.
      watch: {
        ignored: ['**/storage/**', '**/test-results/**', '**/playwright-report/**', '**/.output/**', '**/dist-e2e/**'],
      },
    },
  },
  // Exclus du scan de Nuxt (pages, composants, plugins…).
  ignore: ['storage', 'test-results', 'playwright-report', 'docs'],
  typescript: {
    strict: true,
    typeCheck: false,
  },
  runtimeConfig: {
    public: {
      version: '0.1.0',
      googleActif,
      // Boîte aux lettres de développement (aucun fournisseur configuré en
      // local) : affichée sur /connexion/code. Jamais vraie en production.
      boiteOtpDev,
      // Faux en v1 : seul le règlement « sur place » est proposé pour un service payant.
      paiementEnLigne,
      // A1 : hôte de l'administration (nom d'hôte, sans port). Sert au middleware de route et à l'exclusion
      // de l'invite d'installation, du suivi de visites et du service worker sur ce domaine.
      adminHost,
      // Explorer (annuaire) ouvert : masque les liens vers /explorer quand le frein d'urgence EXPLORER_PUBLIC est serré.
      // Surcharge au runtime : NUXT_PUBLIC_EXPLORER_PUBLIC.
      explorerPublic,
    },
  },
  // `indexable` volontairement absent : une valeur explicite l'emporterait sur `env` et sur
  // NUXT_PUBLIC_SITE_ENV au runtime. Sans lui, indexable <=> env === 'production' (staging = noindex).
  site: {
    url: siteConfig.url,
    name: MARQUE.nom,
    description: SITE_DESCRIPTION,
    defaultLocale: 'fr',
    trailingSlash: false,
    ...(siteConfig.env ? { env: siteConfig.env } : {}),
  },
  // S12 (#147) : l'image de partage est générée par sharp (variante `partage`), pas par nuxt-og-image.
  ogImage: { enabled: false },
  // La canonique est posée par server/middleware/canonique.ts (#146).
  seo: { redirectToCanonicalSiteUrl: false },
  // `@nuxtjs/seo` embarque `nuxt-skew-protection`, qui enregistre son propre service worker (`/_nuxt-skew-sw.js`, portée `/`).
  // Notre `/sw.js` (S15) le REMPLACE à la première visite : l'application y voyait une « nouvelle version » et affichait le
  // message dès la première ouverture, même sur la landing. Un seul service worker : le nôtre. Les erreurs de fragments
  // périmés après un déploiement restent gérées par le manifeste d'application de Nuxt (rechargement automatique).
  skewProtection: { enabled: false },
  robots: {
    // Le groupe `*` (Disallow ROBOTS_DISALLOW, Allow /) vient de construireGroupesRobots : pas de `disallow`
    // de premier niveau, qui créerait un second groupe `*` en double.
    groups: construireGroupesRobots(ROBOTS_IA_POLITIQUE_DEFAUT),
  },
  sitemap: {
    sitemaps: {
      pages: { includeAppSources: false, urls: ['/', '/tarifs'] },
      vitrines: { sources: ['/api/__sitemap__/vitrines'], chunks: SITEMAP_URLS_PAR_CARTE },
      // Explorer v1 : accueil, catégories et lieux qui portent assez de vitrines (EXPLORER_SEUIL_INDEXATION) ; vide si EXPLORER_PUBLIC=false.
      explorer: { sources: ['/api/__sitemap__/explorer'] },
    },
    cacheMaxAgeSeconds: SITEMAP_CACHE_S,
    // Aucun `lastmod` sur `pages.xml` (volontaire) : l'image de production n'a ni `.git` (.dockerignore) ni date de
    // modification fiable des pages (APP_VERSION n'est pas une date de contenu), et un `lastmod` constant à chaque build
    // ou égal à la date du jour serait faux pour Google. Les vitrines portent leur vrai `updated_at`.
    autoLastmod: false,
  },
  aiReady: {
    llmsTxt: { pages: false, sections: [...LLMS_SECTIONS], notes: [...LLMS_NOTES] },
    llmsFullTxt: false,
    contentNegotiation: false,
    botNegotiation: false,
    sitemapMd: false,
    agentSkills: false,
    mcpServerCard: false,
    apiCatalog: false,
    database: false,
    describedby: true,
    llmsTxtCacheSeconds: 3600,
    contentSignal: { aiTrain: false, search: true, aiInput: true, contentUsage: false },
  },
  // Organization du site (nœud `#identity` de chaque page). `url` volontairement absent : le module la lit dans
  // `site.url` au runtime, donc elle suit NUXT_PUBLIC_SITE_URL même si l'image est construite pour un autre hôte.
  schemaOrg: { identity: { type: 'Organization', name: MARQUE.nom, logo: OG_LOGO } },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      // Pas de mode sombre en v1 : le fond par défaut du navigateur reste clair (sinon écran noir au démarrage de
      // l'application installée). Le fond est posé sur `<html>` seulement hors vitrine : une vitrine porte
      // `data-palette` sur `<html>` et son fond vient de sa palette (`body`).
      meta: [
        { name: 'color-scheme', content: 'light' },
        { name: 'theme-color', content: COULEUR_FOND },
      ],
      style: [{ innerHTML: `html:not([data-palette]){background-color:${COULEUR_FOND}}` }],
      // S14 : aucun titre par défaut. Le gabarit `%s | siteName` (nuxt-seo-utils) porte la marque ;
      // un `title` ici la ferait apparaître deux fois sur les pages sans titre propre.
      // S14 (#18) : icônes dans public/brand/. nuxt-seo-utils n'auto-injecte que les
      // fichiers posés à la racine de public/ ; déclarés ici, ces liens remplacent son injection.
      link: [
        { rel: 'manifest', href: '/manifest.json' },
        { rel: 'icon', type: 'image/svg+xml', href: '/brand/favicon.svg', sizes: 'any' },
        { rel: 'icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', type: 'image/png', href: '/brand/apple-touch-icon.png', sizes: '180x180' },
      ],
    },
  },
  fonts: {
    families: [
      // S12 (#159) : graisses réellement utilisées (600/700 titres, 500 initiales décoratives ; 400 jamais).
      // 2026-11-17 (S13-A L1) : Fraunces en plage variable `500 700` (un fichier par style au lieu de trois),
      // normal + italique (témoignage à la une). Seul le fichier latin normal (titres) est préchargé, jamais
      // l'italique. `font-display: swap` et la police de repli calibrée sont ceux par défaut de @nuxt/fonts.
      { name: 'Fraunces', provider: 'google', weights: ['500 700'], subsets: ['latin'], preload: { styles: ['normal'], subsets: ['latin'] } },
      // Figtree : jamais préchargé (texte courant en repli calibré, puis bascule en `swap`).
      { name: 'Figtree', provider: 'google', weights: [400, 500, 600], subsets: ['latin'], preload: false },
    ],
  },
  auth: {
    redirects: {
      login: '/connexion',
      guest: '/studio',
      logout: '/connexion',
      sessionExpired: '/connexion',
    },
  },
  routeRules: {
    ...reglesNoindex,
    // Aucun cache Nitro (`cache`/`swr`/`isr`) sur les pages : le HTML embarque l'état de session, et une clé variant
    // selon l'en-tête `Cookie` crée une entrée mémoire par valeur de cookie (croissance non bornée, déclenchable par
    // n'importe quel client). Le microcache HTML est porté par nginx (deploy/nginx/brandself-cache.conf), qui
    // contourne le cache dès qu'un cookie de session est présent.
    // Studio et onboarding : espace connecté, rendu client uniquement (aucun contenu privé côté serveur).
    '/studio': { ssr: false },
    '/studio/**': { ssr: false, auth: { only: 'user', redirectTo: '/connexion' } },
    '/onboarding': { ssr: false, auth: { only: 'user', redirectTo: '/connexion' } },
    '/connexion': { auth: { only: 'guest', redirectTo: '/studio' } },
    '/connexion/code': { auth: { only: 'guest', redirectTo: '/studio' } },
    // S9 (#89) : page de désabonnement, ouverte depuis un e-mail sans session (aucune règle `auth`), rendue
    // côté serveur. Le jeton est dans l'URL : jamais indexée, jamais en cache, aucun Referer sortant.
    '/desabonnement': {
      robots: NOINDEX_ROUTES['/desabonnement'],
      headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
    },
    // A1 : administration (servie seulement sur ADMIN_HOST, voir server/middleware/00-hote.ts). Rendu client
    // uniquement, jamais indexée ni mise en cache. Aucune règle `auth` du module : l'accès est contrôlé par
    // `requireSuperadmin` (réponse 404 uniforme) et le middleware de route `admin`.
    '/admin/**': {
      ssr: false,
      robots: 'noindex, nofollow',
      headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
    },
    '/api/admin/**': { headers: { 'Cache-Control': 'no-store' } },
  },
  hooks: {
    // `/sitemap.xml` : le module sitemap enregistre lui-même une redirection sans statut (307, temporaire) pendant son
    // installation ; ce hook passe après tous les modules et la remplace par un 301 vers `/sitemap_index.xml`.
    'nitro:config': (nitroConfig) => {
      nitroConfig.routeRules ??= {}
      forcerRedirectionSitemap(nitroConfig.routeRules)
    },
  },
  // Serveur de dev lié à 127.0.0.1 (boucle locale IPv4) : par défaut Node résout `localhost` en ::1 et
  // n'écoute qu'en IPv6, ce qui fait refuser le WebSocket HMR par Firefox (NS_ERROR_WEBSOCKET_CONNECTION_REFUSED)
  // alors que le HTTP passe. Jamais `0.0.0.0` ni `::` : la boîte OTP de dev (/api/dev/boite-otp) serait
  // lisible depuis tout le réseau local. `localhost` reste utilisable dans le navigateur.
  devServer: { host: '127.0.0.1' },
  // Développement uniquement : les sous-modules lourds de @nuxtjs/seo sont coupés.
  // nuxt-og-image télécharge des polices depuis fonts.gstatic.com pendant le build
  // Nitro de dev ; un échec réseau fait échouer ce build (« dev server unavailable »).
  // Rien n'est modifié en production (`$production` et la configuration de base).
  $development: {
    ogImage: { enabled: false },
    linkChecker: { enabled: false },
    aiReady: { enabled: false },
    sitemap: { enabled: false },
    robots: { enabled: false },
    // Pas de sourcemaps en dev : `combineSourcemaps` pèse ~8 s de CPU au premier rendu.
    sourcemap: { server: false, client: false },
    nitro: { externals: { trace: false } },
  },
  compatibilityDate: '2025-07-15',
  // Production : les fichiers de `.output/public` (CSS, JS, SVG) sont précompressés au build (gzip et brotli) et servis avec
  // `Content-Encoding` selon l'en-tête `Accept-Encoding`. Sans cela, le serveur Node les envoie bruts (mesuré par Lighthouse
  // le 2026-11-17 : transfert = taille réelle, 779 Kio d'économie possible sur /tarifs) et seuls les hôtes nginx qui compressent
  // eux-mêmes (deploy/nginx/admin.conf) en profitent.
  nitro: { compressPublicAssets: { gzip: true, brotli: true } },
  // Désactivé : les Nuxt DevTools alourdissent fortement le dev sur 7 Go de RAM.
  // Réactiver ponctuellement avec `devtools: { enabled: true }`.
  devtools: { enabled: false },
})
