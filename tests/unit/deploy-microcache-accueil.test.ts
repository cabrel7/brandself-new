import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Microcache nginx de l'accueil et des tarifs (docs/deploiement-test.md §18) : lit les fichiers d'exemple et la documentation. Aucun nginx
// n'est lancé : ce test fige les règles de sécurité (adresses exactes, aucun cache pour un visiteur avec cookie ou Authorization, rien
// d'enregistré si Set-Cookie, 200 seulement, 10 s, zone distincte) pour qu'une modification qui ferait fuiter une page entre visiteurs casse la CI.

const RACINE = resolve(__dirname, '..', '..')
const lire = (chemin: string): string => readFileSync(resolve(RACINE, chemin), 'utf8')

const CONF_SITE = 'deploy/nginx/jesuis-pro.conf.example'
const CONF_HTTP = 'deploy/nginx/brandself-microcache-accueil.conf'
const CONF_LOCATION = 'deploy/nginx/brandself-microcache-accueil-location.conf'
const CONF_STATIQUE_HTTP = 'deploy/nginx/brandself-cache-statique.conf'
const CONF_PROXY = 'deploy/nginx/jesuis-komerce-proxy.conf.example'
const CONF_STATIQUE_LOCATION = 'deploy/nginx/brandself-cache-statique-location.conf'
const SNIPPET = 'brandself-microcache-accueil-location.conf'
const ZONE = 'jesuis_pro_pages'
const CHEMIN_CACHE = '/var/cache/nginx/jesuis-pro-pages'
const SECONDES_VALIDITE = 10
const SECONDES_INACTIF_MAX = 60
const TITRE_DOC = '## 18. Microcache nginx de l\'accueil, des tarifs et d\'Explorer (10 s)'
// `/explorer` (accueil d'Explorer, annuaire public) : seule page d'Explorer en cache nginx ; les catégories et les lieux restent servis par l'application.
const PAGES = ['/', '/explorer', '/tarifs']

/** Directives sans commentaires ni lignes vides. */
function code(source: string): string {
  return source
    .split('\n')
    .map(l => l.replace(/^\s*#.*$/, '').replace(/\s+#\s.*$/, ''))
    .filter(l => l.trim() !== '')
    .join('\n')
}

function corpsDepuis(source: string, debut: number): string {
  let profondeur = 0
  for (let i = debut; i < source.length; i++) {
    if (source[i] === '{') profondeur++
    else if (source[i] === '}') {
      profondeur--
      if (profondeur === 0) return source.slice(debut + 1, i)
    }
  }
  throw new Error('accolade fermante introuvable')
}

function blocServer(source: string, hote: string): string {
  const s = code(source)
  const re = /^server\s*\{/gm
  for (let m = re.exec(s); m !== null; m = re.exec(s)) {
    const corps = corpsDepuis(s, m.index + m[0].length - 1)
    if (new RegExp(`^\\s*server_name\\s+${hote.replace(/\./g, '\\.')};`, 'm').test(corps)) return corps
  }
  throw new Error(`bloc server ${hote} introuvable`)
}

interface Location { modificateur: string, chemin: string, corps: string }

function locations(corpsServer: string): Location[] {
  const resultat: Location[] = []
  const re = /^\s*location\s+(?:(\^~|~\*|~|=)\s+)?("[^"]+"|\S+)\s*\{/gm
  for (let m = re.exec(corpsServer); m !== null; m = re.exec(corpsServer)) {
    const corps = corpsDepuis(corpsServer, m.index + m[0].length - 1)
    resultat.push({ modificateur: m[1] ?? '', chemin: (m[2] ?? '').replace(/^"|"$/g, ''), corps })
    re.lastIndex = m.index + m[0].length + corps.length
  }
  return resultat
}

function correspond(loc: Location, chemin: string): boolean {
  if (loc.modificateur === '=') return chemin === loc.chemin
  if (loc.modificateur === '~') return new RegExp(loc.chemin).test(chemin)
  if (loc.modificateur === '~*') return new RegExp(loc.chemin, 'i').test(chemin)
  return chemin.startsWith(loc.chemin)
}

/** Location retenue par nginx : `=` exact, sinon le plus long préfixe `^~`, sinon la première regex, sinon le plus long préfixe. */
function retenue(locs: Location[], chemin: string): Location | undefined {
  const exacte = locs.find(l => l.modificateur === '=' && correspond(l, chemin))
  if (exacte) return exacte
  const prefixes = locs.filter(l => ['', '^~'].includes(l.modificateur) && correspond(l, chemin)).sort((a, b) => b.chemin.length - a.chemin.length)
  const coupant = prefixes.find(l => l.modificateur === '^~')
  const regex = locs.find(l => ['~', '~*'].includes(l.modificateur) && correspond(l, chemin))
  return coupant ?? regex ?? prefixes[0]
}

/** Valeurs d'une directive `nom a b c;` (premier exemplaire), sous forme de mots. */
function directive(source: string, nom: string): string[] {
  const m = new RegExp(`^\\s*${nom}\\s+([^;]+);`, 'm').exec(source)
  return m ? (m[1] ?? '').trim().split(/\s+/) : []
}

/** Corps d'un `map <source> <variable> { … }` : paires clé/valeur. */
function table(source: string, variable: string): { source: string, entrees: Record<string, string> } {
  const m = new RegExp(`^map\\s+(\\S+)\\s+\\${variable}\\s*\\{([^}]*)\\}`, 'm').exec(source)
  if (!m) throw new Error(`map ${variable} introuvable`)
  const entrees: Record<string, string> = {}
  for (const l of (m[2] ?? '').split('\n')) {
    const e = /^\s*("[^"]*"|\S+)\s+(\S+);/.exec(l)
    if (e) entrees[(e[1] ?? '').replace(/^"|"$/g, '')] = e[2] ?? ''
  }
  return { source: m[1] ?? '', entrees }
}

describe('microcache nginx de l\'accueil et des tarifs', () => {
  const site = lire(CONF_SITE)
  const siteCode = code(site)
  const http = code(lire(CONF_HTTP))
  const snippet = code(lire(CONF_LOCATION))
  const locSite = locations(blocServer(site, 'jesuis.pro'))
  const pages = locSite.filter(l => l.corps.includes(SNIPPET))

  it('périmètre : exactement `= /`, `= /explorer` et `= /tarifs`, rien d\'autre ne passe par le snippet', () => {
    expect(pages.map(l => `${l.modificateur} ${l.chemin}`).sort()).toEqual(['= /', '= /explorer', '= /tarifs'])
    // Les autres blocs `server` (www, port 80, administration) n'y touchent pas.
    for (const hote of ['www.jesuis.pro', 'admin.jesuis.pro']) expect(blocServer(site, hote)).not.toContain('microcache')
    expect(siteCode.split('\n').filter(l => l.includes(SNIPPET)).length).toBe(3)
    // Chaque location du snippet ne contient que l'include (aucun réglage local qui affaiblirait les règles).
    for (const loc of pages) expect(code(loc.corps).trim()).toBe(`include /etc/nginx/${SNIPPET};`)
  })

  it('jamais en cache : studio, connexion, onboarding, api, admin, mcp, vitrines, variantes de chemin, fichiers statiques', () => {
    const prives = [
      '/studio', '/studio/profil', '/connexion', '/connexion/code', '/onboarding', '/api/health', '/api/auth/session', '/api/anything',
      '/admin', '/api/admin/x', '/mcp', '/dr-cabrel', '/cabrel-levis', '/cabrel-levis/services', '/tarifs/', '/tarifsx', '/desabonnement',
      '/explorer/', '/explorer/recherche', '/explorer/favoris', '/explorer/categories/cardiologue', '/explorerx', '/api/explorer/accueil',
      '/robots.txt', '/sitemap.xml', '/_nuxt/builds/latest.json', '/medias/', '//',
    ]
    for (const chemin of prives) {
      const loc = retenue(locSite, chemin)
      expect(loc, `aucune location pour ${chemin}`).toBeDefined()
      expect(loc?.corps.includes(SNIPPET), `${chemin} ne doit pas passer par le microcache`).toBe(false)
    }
    for (const chemin of PAGES) expect(retenue(locSite, chemin)?.corps).toContain(SNIPPET)
    // Les deux seules adresses exactes sont des adresses de page : jamais d'expression régulière ni de préfixe.
    for (const loc of pages) expect(loc.modificateur).toBe('=')
  })

  it('contournement en lecture ET en écriture : cookie, Authorization, paramètres d\'URL (et Set-Cookie en écriture)', () => {
    const bypass = directive(snippet, 'proxy_cache_bypass')
    const sans = directive(snippet, 'proxy_no_cache')
    for (const v of ['$mc_cookie', '$mc_authorization', '$mc_args']) {
      expect(bypass, `proxy_cache_bypass sans ${v}`).toContain(v)
      expect(sans, `proxy_no_cache sans ${v}`).toContain(v)
    }
    expect(sans).toContain('$mc_set_cookie')
    // Aucune valeur constante qui neutraliserait le contournement.
    expect([...bypass, ...sans].filter(v => !v.startsWith('$'))).toEqual([])
    expect(snippet).not.toMatch(/proxy_cache_lock off/)
    expect(snippet).not.toMatch(/proxy_cache_convert_head|proxy_cache_revalidate on|proxy_cache_background_update/)
  })

  it('les maps : cookie, Authorization, query et Set-Cookie ; vide = 0, toute autre valeur = 1', () => {
    const attendues: Record<string, string> = {
      $mc_cookie: '$http_cookie',
      $mc_authorization: '$http_authorization',
      $mc_args: '$args',
      $mc_set_cookie: '$upstream_http_set_cookie',
    }
    for (const [variable, source] of Object.entries(attendues)) {
      const t = table(http, variable)
      expect(t.source, variable).toBe(source)
      expect(t.entrees.default, `${variable} : défaut`).toBe('1')
      expect(t.entrees[''], `${variable} : valeur vide`).toBe('0')
      expect(Object.keys(t.entrees).sort()).toEqual(['', 'default'])
    }
  })

  it('200 seulement, 10 secondes, clé sans query ni cookie, GET/HEAD, verrou, pas de mise à jour en arrière-plan', () => {
    const valides = [...snippet.matchAll(/^proxy_cache_valid\s+([^;]+);/gm)].map(m => (m[1] ?? '').trim().split(/\s+/))
    expect(valides).toEqual([['200', `${SECONDES_VALIDITE}s`]])
    expect(directive(snippet, 'proxy_cache_key')).toEqual(['$scheme$host$uri'])
    expect(directive(snippet, 'proxy_cache_methods')).toEqual(['GET', 'HEAD'])
    expect(directive(snippet, 'proxy_cache_lock')).toEqual(['on'])
    expect(snippet).not.toMatch(/\$args|\$request_uri|\$http_cookie|\$cookie_|proxy_cache_valid\s+any/)
    expect(directive(snippet, 'proxy_cache_use_stale').sort()).toEqual(['error', 'timeout', 'updating'])
    expect(snippet).not.toMatch(/^proxy_cache_min_uses/m)
  })

  it('les en-têtes de l\'amont qui forceraient ou empêcheraient la mise en cache sont ignorés, mais JAMAIS Set-Cookie', () => {
    const ignores = directive(snippet, 'proxy_ignore_headers')
    for (const h of ['X-Accel-Expires', 'Expires', 'Cache-Control']) expect(ignores).toContain(h)
    expect(ignores).not.toContain('Set-Cookie')
    expect(snippet).not.toMatch(/proxy_hide_header Set-Cookie/)
    // Une réponse peut être produite pour un visiteur : le cookie et Authorization sont TRANSMIS à l'application (visiteur contournant le cache).
    expect(snippet).not.toMatch(/proxy_set_header (Cookie|Authorization)\b/)
    // Codage : une seule variante en cache.
    expect(snippet).toMatch(/^proxy_set_header Accept-Encoding "";/m)
  })

  it('en-têtes de proxy identiques au fichier de proxy partagé, sauf `proxy_cache off` ; en-têtes de sécurité identiques au snippet statique', () => {
    const proxy = code(lire(CONF_PROXY)).split('\n').filter(l => l !== 'proxy_cache off;')
    for (const ligne of proxy) expect(snippet.split('\n'), `ligne de proxy absente : ${ligne}`).toContain(ligne)
    expect(snippet).not.toMatch(/proxy_cache off/)
    const statique = code(lire(CONF_STATIQUE_LOCATION)).split('\n')
    const entetes = statique.filter(l => l.startsWith('add_header '))
    expect(entetes.length).toBeGreaterThanOrEqual(6)
    for (const ligne of entetes) expect(snippet.split('\n'), `en-tête absent : ${ligne}`).toContain(ligne)
    expect(snippet).toMatch(/^add_header X-Cache-Status \$upstream_cache_status always;/m)
    // Les `add_header` du serveur (location sans ajout) : mêmes valeurs que dans le site, sauf noindex posé au serveur (documenté §18.2).
    const serveur = blocServer(site, 'jesuis.pro')
    for (const nom of ['Strict-Transport-Security', 'Alt-Svc', 'X-Frame-Options', 'X-Content-Type-Options', 'Referrer-Policy']) {
      const ligneServeur = serveur.split('\n').map(l => l.trim()).find(l => l.startsWith(`add_header ${nom} `))
      expect(ligneServeur, nom).toBeDefined()
      expect(snippet.split('\n'), nom).toContain(ligneServeur)
    }
  })

  it('zone DISTINCTE du cache statique et des médias : chemin, taille, inactivité, pas de dossier temporaire', () => {
    const zone = /^proxy_cache_path\s+(\S+)\s+([^;]+);/m.exec(http)
    expect(zone?.[1]).toBe(CHEMIN_CACHE)
    expect(zone?.[2]).toContain(`keys_zone=${ZONE}:`)
    expect(zone?.[2]).toMatch(/max_size=\d{1,2}m\b/)
    expect(Number(/max_size=(\d+)m/.exec(zone?.[2] ?? '')?.[1])).toBeLessThanOrEqual(50)
    expect(zone?.[2]).toContain('use_temp_path=off')
    const inactif = /inactive=(\d+)([sm])/.exec(zone?.[2] ?? '')
    expect(inactif).not.toBeNull()
    expect(Number(inactif?.[1]) * (inactif?.[2] === 'm' ? 60 : 1)).toBeLessThanOrEqual(SECONDES_INACTIF_MAX)
    expect(directive(snippet, 'proxy_cache')).toEqual([ZONE])
    // Ni le chemin ni le nom de zone ne servent déjà au cache statique ; les deux fichiers ne déclarent pas les mêmes variables.
    const statique = code(lire(CONF_STATIQUE_HTTP))
    expect(statique).not.toContain(ZONE)
    expect(statique).not.toContain(CHEMIN_CACHE)
    expect([...statique.matchAll(/^proxy_cache_path\s+(\S+)/gm)].map(m => m[1])).not.toContain(CHEMIN_CACHE)
    const variables = [...http.matchAll(/^map\s+\S+\s+(\$\w+)/gm)].map(m => m[1])
    const variablesStatique = [...statique.matchAll(/^map\s+\S+\s+(\$\w+)/gm)].map(m => m[1])
    for (const v of variables) expect(variablesStatique).not.toContain(v)
    expect(http).not.toMatch(/map_hash_bucket_size/)
  })

  it('le site inclut le fichier du contexte http hors de tout `server` ; toute variable $mc_ utilisée est définie', () => {
    const include = siteCode.indexOf('include /etc/nginx/brandself-microcache-accueil.conf;')
    expect(include).toBeGreaterThanOrEqual(0)
    expect(include).toBeLessThan(siteCode.search(/^server\s*\{/m))
    const definies = new Set([...http.matchAll(/^map\s+\S+\s+(\$mc_\w+)\s*\{/gm)].map(m => m[1]))
    const utilisees = new Set([...snippet.matchAll(/\$mc_\w+/g)].map(m => m[0]))
    expect(utilisees.size).toBe(4)
    for (const v of utilisees) expect(definies.has(v), `${v} non défini`).toBe(true)
  })

  it('la redirection www, le cache statique et l\'administration ne sont pas modifiés', () => {
    expect(blocServer(site, 'www.jesuis.pro')).toContain('return 301 https://jesuis.pro$request_uri;')
    expect(blocServer(site, 'www.jesuis.pro')).not.toContain('proxy_cache')
    expect(blocServer(site, 'admin.jesuis.pro')).not.toMatch(/proxy_cache\s+(?!off\b)/)
    expect(locSite.find(l => l.modificateur === '' && l.chemin === '/')?.corps).toContain('jesuis-komerce-proxy.conf')
  })

  it('la documentation : section, prérequis www-data, installation par reload, vérification, retour arrière, risques', () => {
    const doc = lire('docs/deploiement-test.md')
    expect(doc).toContain(TITRE_DOC)
    const section = doc.slice(doc.indexOf(TITRE_DOC))
    expect(section).toContain(`sudo install -d -o www-data -g www-data -m 0700 ${CHEMIN_CACHE}`)
    expect(section).toContain('sudo nginx -t && sudo systemctl reload nginx')
    expect(section).not.toMatch(/systemctl restart nginx/)
    for (const mot of ['x-cache-status: MISS', 'x-cache-status: HIT', 'BYPASS', 'Authorization', 'Cookie:', '/studio', '/connexion', '/api/health', 'cabrel-levis',
      'jesuis-pro.conf.avant-microcache', 'accueil-connecte.global.ts', 'proxy_ignore_headers', ZONE, `sudo find ${CHEMIN_CACHE} -mindepth 1 -delete`]) {
      expect(section, mot).toContain(mot)
    }
    expect(section).toMatch(/périmée jusqu'à 10 s après un déploiement/)
    expect(section).toContain('/_nuxt/builds/latest.json')
    for (const f of ['brandself-microcache-accueil.conf', SNIPPET]) expect(section).toContain(f)
  })
})
