import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Cohérence du cache nginx des fichiers statiques et des images (docs/deploiement-test.md §17) : lit les fichiers d'exemple et la
// documentation. Aucun nginx n'est lancé : ce test fige les règles de sécurité (liste fermée de préfixes, rien de privé en cache,
// 200 seulement, verrou, contournement Authorization) pour qu'un renommage ou une location ajoutée par erreur casse la CI.

const RACINE = resolve(__dirname, '..', '..')
const lire = (chemin: string): string => readFileSync(resolve(RACINE, chemin), 'utf8')

const CONF_SITE = 'deploy/nginx/jesuis-pro.conf.example'
const CONF_HTTP = 'deploy/nginx/brandself-cache-statique.conf'
const CONF_LOCATION = 'deploy/nginx/brandself-cache-statique-location.conf'
const DOC = 'docs/deploiement-test.md'

const SNIPPET = 'brandself-cache-statique-location.conf'
const CHEMIN_CACHE = '/var/cache/nginx/jesuis-pro'
const ZONE = 'jesuis_pro_statique'
const ZONE_MEDIAS = 'jesuis_pro_medias'
const CHEMIN_CACHE_MEDIAS = '/var/cache/nginx/jesuis-pro-medias'
const TITRE_DOC = '## 17. Cache nginx des fichiers statiques et des images'
const SECONDES_404_MEDIAS_MAX = 10
const SECONDES_200_MEDIAS_MAX = 600

/** Directives sans commentaires ni lignes vides. */
function code(source: string): string {
  return source
    .split('\n')
    .map(l => l.replace(/^\s*#.*$/, '').replace(/\s+#\s.*$/, ''))
    .filter(l => l.trim() !== '')
    .join('\n')
}

/** Corps (sans accolades extérieures) du bloc qui s'ouvre à `debut` (position de `{`). */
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

/** Corps du bloc `server` dont le `server_name` est exactement `hote` (commentaires retirés avant). */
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

/** Location de premier niveau d'un bloc `server`. */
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

/** Vrai si la location (préfixe, `^~`, `=`, `~`, `~*`) s'applique à ce chemin. */
function correspond(loc: Location, chemin: string): boolean {
  if (loc.modificateur === '=') return chemin === loc.chemin
  if (loc.modificateur === '~') return new RegExp(loc.chemin).test(chemin)
  if (loc.modificateur === '~*') return new RegExp(loc.chemin, 'i').test(chemin)
  return chemin.startsWith(loc.chemin)
}

const metEnCache = (loc: Location): boolean => loc.corps.includes(SNIPPET) || /^\s*proxy_cache\s+(?!off\b)\S+;/m.test(loc.corps)
// Microcache de l'accueil (§18, tests/unit/deploy-microcache-accueil.test.ts) : deux adresses exactes, snippet et zone distincts.
const SNIPPET_PAGES = 'brandself-microcache-accueil-location.conf'
const estMicrocachePages = (loc: Location): boolean => loc.modificateur === '=' && ['/', '/tarifs'].includes(loc.chemin) && loc.corps.includes(SNIPPET_PAGES)

/** Durée nginx (« 30d », « 10s », « 1h ») en secondes. */
function secondes(duree: string): number {
  const m = /^(\d+)(s|m|h|d|y)?$/.exec(duree)
  if (!m) throw new Error(`durée illisible : ${duree}`)
  const facteurs: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400, y: 31536000 }
  return Number(m[1]) * (facteurs[m[2] ?? 's'] ?? 1)
}

/** Lignes `proxy_cache_valid <codes...> <durée>;` : [codes, durée en secondes]. */
function durees(corps: string): { codes: string[], secondes: number }[] {
  return [...corps.matchAll(/^\s*proxy_cache_valid\s+([^;]+);/gm)].map((m) => {
    const mots = (m[1] ?? '').trim().split(/\s+/)
    const duree = mots.pop() ?? ''
    return { codes: mots, secondes: secondes(duree) }
  })
}

describe('cache nginx des fichiers statiques et des images', () => {
  const site = lire(CONF_SITE)
  const siteCode = code(site)
  const http = code(lire(CONF_HTTP))
  const snippet = code(lire(CONF_LOCATION))
  const serveurSite = blocServer(site, 'jesuis.pro')
  const locSite = locations(serveurSite)
  const cachees = locSite.filter(l => metEnCache(l) && !estMicrocachePages(l))

  it('met en cache une liste FERMÉE de préfixes, rien d\'autre', () => {
    const attendues = ['^~ /_nuxt/', '^~ /_ipx/', '^~ /brand/', '^~ /landing/', '~ "^/medias/[0-9a-f-]{36}/[a-z0-9._-]+$"']
    const trouvees = cachees.map(l => `${l.modificateur} ${l.chemin.includes('{') ? `"${l.chemin}"` : l.chemin}`.trim())
    expect(trouvees.sort()).toEqual(attendues.sort())
    // Toute location mise en cache passe par le snippet commun (une seule source des règles de sécurité).
    for (const loc of cachees) expect(loc.corps).toContain(SNIPPET)
  })

  it('ne met jamais en cache les routes privées, les pages HTML, le manifeste de version ni la santé', () => {
    const prives = [
      '/tarifs/', '/dr-cabrel', '/dr-cabrel/services', '/api/health', '/api/auth/session', '/api/anything', '/studio', '/studio/profil',
      '/admin', '/api/admin/x', '/mcp', '/connexion', '/connexion/code', '/onboarding', '/robots.txt', '/sitemap_index.xml',
      '/_nuxt/builds/latest.json', '/_nuxt/builds/meta/abc.json', '/medias/', '/medias/not-a-uuid/400.webp',
    ]
    for (const chemin of prives) {
      // Location retenue par nginx : `=` exact, sinon le plus long préfixe `^~` ; sinon la première expression régulière ; sinon le plus long préfixe.
      const exacte = locSite.find(l => l.modificateur === '=' && correspond(l, chemin))
      const prefixes = locSite.filter(l => ['', '^~'].includes(l.modificateur) && correspond(l, chemin)).sort((a, b) => b.chemin.length - a.chemin.length)
      const prefixeCoupant = prefixes.find(l => l.modificateur === '^~')
      const regex = locSite.find(l => ['~', '~*'].includes(l.modificateur) && correspond(l, chemin))
      const retenue = exacte ?? (prefixeCoupant ?? regex ?? prefixes[0])
      expect(retenue, `aucune location pour ${chemin}`).toBeDefined()
      expect(retenue ? metEnCache(retenue) : true, `${chemin} ne doit pas être mis en cache`).toBe(false)
    }
  })

  it('met en cache les chemins attendus avec la bonne location', () => {
    const attendus: Record<string, string> = {
      '/_nuxt/CnmsFCOo.js': '/_nuxt/',
      '/_ipx/f_webp&s_1000x1049/landing/med.jpg': '/_ipx/',
      '/brand/logo.svg': '/brand/',
      '/landing/med.jpg': '/landing/',
    }
    for (const [chemin, prefixe] of Object.entries(attendus)) {
      expect(cachees.some(l => l.chemin === prefixe && correspond(l, chemin))).toBe(true)
    }
    const media = cachees.find(l => l.chemin.startsWith('^/medias/'))
    expect(media && correspond(media, '/medias/0b9d4f3a-1111-4222-8333-444455556666/400.webp')).toBe(true)
    expect(media && correspond(media, '/medias/0b9d4f3a-1111-4222-8333-444455556666/partage.jpg')).toBe(true)
  })

  it('les location sans cache gardent `proxy_cache off` (fichier de proxy partagé)', () => {
    const proxy = code(lire('deploy/nginx/jesuis-komerce-proxy.conf.example'))
    expect(proxy).toMatch(/^proxy_cache off;/m)
    for (const loc of locSite.filter(l => !metEnCache(l))) expect(loc.corps).not.toContain(SNIPPET)
    expect(locSite.find(l => l.chemin === '/_nuxt/builds/')?.corps).toContain('jesuis-komerce-proxy.conf')
    expect(locSite.find(l => l.chemin === '/' && l.modificateur === '')?.corps).toContain('jesuis-komerce-proxy.conf')
  })

  it("l'administration (hôte admin) n'a aucun cache", () => {
    const admin = blocServer(site, 'admin.jesuis.pro')
    expect(admin).not.toMatch(/proxy_cache\s+(?!off\b)/)
    expect(admin).not.toContain('brandself-cache-statique')
    expect(admin).not.toContain('X-Cache-Status')
    // Les autres blocs (www, port 80) n'en ont pas non plus.
    expect(blocServer(site, 'www.jesuis.pro')).not.toContain('proxy_cache')
  })

  it('le snippet commun : verrou, GET/HEAD, Authorization jamais en cache, cookie jamais transmis ni mis en clé', () => {
    expect(snippet).toMatch(/^proxy_cache_lock on;/m)
    expect(snippet).toMatch(/^proxy_cache_methods GET HEAD;/m)
    // La zone est posée par chaque location (celle des médias est distincte) : jamais dans le snippet commun.
    expect(snippet).not.toMatch(/^proxy_cache\s/m)
    expect(snippet).toMatch(/^proxy_no_cache \$jp_authorization;/m)
    expect(snippet).toMatch(/^proxy_set_header Cookie "";/m)
    expect(snippet).toMatch(/^proxy_set_header Authorization "";/m)
    expect(snippet).toMatch(/^proxy_ignore_headers [^;]*Set-Cookie[^;]*;/m)
    expect(snippet).toMatch(/^proxy_hide_header Set-Cookie;/m)
    expect(snippet).toMatch(/^add_header X-Cache-Status \$upstream_cache_status always;/m)
    expect(snippet).not.toMatch(/proxy_cache_valid/)
    // Rien de ce fichier ne désactive le verrou ni n'accepte les méthodes d'écriture.
    expect(snippet).not.toMatch(/proxy_cache_lock off|POST|PUT|DELETE|PATCH/)
  })

  it('chaque location en cache : clé sans cookie, contournement Authorization, 200 seulement (404 court sur les médias)', () => {
    for (const loc of cachees) {
      const cle = /^\s*proxy_cache_key\s+"([^"]+)";/m.exec(loc.corps)
      expect(cle, `clé absente : ${loc.chemin}`).not.toBeNull()
      expect(cle?.[1]).not.toMatch(/cookie|authorization|\$args|\$request_uri/i)
      expect(loc.corps).toMatch(/^\s*proxy_cache_bypass [^;]*\$jp_authorization[^;]*;/m)
      expect(loc.corps).not.toMatch(/proxy_cache_lock off|proxy_no_cache\s+0|proxy_cache_bypass\s+0/)
      const valides = durees(loc.corps)
      expect(valides.length, `proxy_cache_valid absent : ${loc.chemin}`).toBeGreaterThan(0)
      for (const v of valides) {
        // Jamais « proxy_cache_valid <durée> » sans code (= 200, 301, 302), jamais `any`, jamais de 4xx/5xx sauf le 404 des médias.
        expect(v.codes.length).toBeGreaterThan(0)
        for (const code of v.codes) {
          if (loc.chemin.startsWith('^/medias/') && code === '404') expect(v.secondes).toBeLessThanOrEqual(SECONDES_404_MEDIAS_MAX)
          else expect(code).toBe('200')
        }
      }
    }
    const medias = cachees.find(l => l.chemin.startsWith('^/medias/'))
    expect(medias).toBeDefined()
    const dureesMedias = medias ? durees(medias.corps) : []
    const ok = dureesMedias.find(v => v.codes.includes('200'))
    expect(ok?.secondes).toBeLessThanOrEqual(SECONDES_200_MEDIAS_MAX)
    expect(dureesMedias.some(v => v.codes.includes('404'))).toBe(true)
  })

  it('/medias/ : durée courte, aucune mise à jour en arrière-plan, rafraîchissement par secret, secret jamais transmis', () => {
    const medias = cachees.find(l => l.chemin.startsWith('^/medias/'))
    expect(medias?.corps).toMatch(/proxy_cache_bypass [^;]*\$bs_medias_refresh[^;]*;/)
    expect(medias?.corps).toMatch(/proxy_set_header X-Cache-Refresh "";/)
    expect(medias?.corps).toMatch(/proxy_cache_use_stale error timeout updating;/)
    expect(medias?.corps).not.toContain('proxy_cache_background_update on')
    // Le Cache-Control de l'application (immutable pour un 200, no-store pour un 404) est transmis tel quel.
    expect(medias?.corps).not.toMatch(/Cache-Control/)
    // Le secret vient du fichier hors dépôt, include NON optionnel (nginx -t échoue s'il manque) et sans valeur réelle dans le dépôt.
    expect(http).toMatch(/^include \/etc\/nginx\/brandself-medias-secret\.conf;/m)
    expect(lire('deploy/nginx/brandself-medias-secret.conf.exemple')).toContain('CHANGER-MOI')
  })

  it('/_nuxt/ garde le Cache-Control de l\'application ; les fichiers non empreintés ne sont jamais `immutable`', () => {
    const nuxt = cachees.find(l => l.chemin === '/_nuxt/')
    expect(nuxt?.corps).not.toMatch(/Cache-Control/)
    for (const prefixe of ['/_ipx/', '/brand/', '/landing/']) {
      const loc = cachees.find(l => l.chemin === prefixe)
      expect(loc?.corps).toMatch(/add_header Cache-Control \$jp_cc_fichiers always;/)
      expect(loc?.corps).not.toMatch(/immutable/)
    }
    expect(http).not.toMatch(/immutable/)
    expect(http).toMatch(/default\s+"no-cache";/)
  })

  it('les préfixes mis en cache ne peuvent jamais être un nom de vitrine (sinon ses pages HTML seraient figées comme des fichiers)', async () => {
    const { isReserved } = await import('../../shared/reserved')
    for (const prefixe of ['brand', 'landing', 'medias', '_nuxt', '_ipx']) {
      const valide = /^[A-Za-z0-9-]{3,30}$/.test(prefixe)
      expect(!valide || isReserved(prefixe), prefixe).toBe(true)
    }
  })

  it('la zone : chemin, taille, durée d\'inactivité, pas de dossier temporaire ; nom identique partout', () => {
    const zone = /^proxy_cache_path\s+(\S+)\s+([^;]+);/m.exec(http)
    expect(zone?.[1]).toBe(CHEMIN_CACHE)
    expect(zone?.[2]).toMatch(new RegExp(`keys_zone=${ZONE}:\\d+m`))
    expect(zone?.[2]).toMatch(/max_size=\d+[mg]/)
    expect(zone?.[2]).toMatch(/inactive=\d+[smhd]/)
    expect(zone?.[2]).toContain('use_temp_path=off')
    for (const loc of cachees) {
      const attendue = loc.chemin.startsWith('^/medias/') ? ZONE_MEDIAS : ZONE
      expect(loc.corps, loc.chemin).toMatch(new RegExp(`^\\s*proxy_cache ${attendue};`, 'm'))
    }
    // Zone des médias distincte : des 404 inventés par un client n'évincent pas les fichiers du site ; `inactive` court, plafond dur.
    const zoneMedias = /^proxy_cache_path\s+(\S+)\s+([^;]+);/m.exec(http.slice(http.indexOf(CHEMIN_CACHE) + CHEMIN_CACHE.length))
    expect(zoneMedias?.[1]).toBe(CHEMIN_CACHE_MEDIAS)
    expect(zoneMedias?.[2]).toMatch(new RegExp(`keys_zone=${ZONE_MEDIAS}:\\d+m`))
    expect(zoneMedias?.[2]).toMatch(/max_size=\d+[mg]/)
    expect(zoneMedias?.[2]).toMatch(/inactive=[1-9]h/)
    expect(zoneMedias?.[2]).toContain('use_temp_path=off')
    // `map_hash_bucket_size` AVANT tout `map` (clé de 64 caractères du secret).
    expect(http.indexOf('map_hash_bucket_size')).toBeGreaterThanOrEqual(0)
    expect(http.indexOf('map_hash_bucket_size')).toBeLessThan(http.indexOf('map '))
    expect(http.indexOf('include /etc/nginx/brandself-medias-secret.conf;')).toBeLessThan(http.indexOf('map $http_authorization'))
  })

  it('le site inclut le fichier du contexte http hors de tout `server`, et chaque variable $jp_* utilisée est définie par un map', () => {
    const include = siteCode.indexOf('include /etc/nginx/brandself-cache-statique.conf;')
    expect(include).toBeGreaterThanOrEqual(0)
    expect(include).toBeLessThan(siteCode.search(/^server\s*\{/m))
    const definies = new Set([...http.matchAll(/^map\s+\S+\s+(\$jp_\w+)\s*\{/gm)].map(m => m[1]))
    const utilisees = new Set([...(siteCode + snippet).matchAll(/\$jp_\w+/g)].map(m => m[0]))
    expect(utilisees.size).toBeGreaterThan(0)
    for (const v of utilisees) expect(definies.has(v), `${v} non défini`).toBe(true)
    // Les fichiers à poser sur le VPS sont cités avec leur chemin d'installation.
    expect(snippet).not.toMatch(/\$http_cookie/)
    expect(http).not.toMatch(/\$http_cookie/)
  })

  it('le journal ajoute cs= APRÈS rt/urt : les commandes awk du §16 (agent = $4) ne bougent pas', () => {
    const format = site.split('\n').find(l => l.startsWith('log_format jesuis_pro '))
    expect(format).toBeDefined()
    const f = format ?? ''
    expect(f.indexOf('"$http_user_agent"')).toBeLessThan(f.indexOf('rt=$request_time'))
    expect(f.indexOf('urt=$upstream_response_time')).toBeLessThan(f.indexOf('cs=$upstream_cache_status'))
    // Un seul champ entre guillemets avant l'agent : requête = $2, agent = $4.
    expect((f.match(/"/g) ?? []).length).toBe(4)
    expect(f).not.toMatch(/\$http_(cookie|authorization|referer)/)
    expect(lire(DOC)).toContain("awk -F'\"'")
  })

  it('la documentation : section, prérequis, installation par reload, vérification MISS/HIT, retour arrière, risques', () => {
    const doc = lire(DOC)
    expect(doc).toContain(TITRE_DOC)
    const section = doc.slice(doc.indexOf(TITRE_DOC))
    expect(section).toContain(CHEMIN_CACHE)
    expect(section).toContain(CHEMIN_CACHE_MEDIAS)
    expect(section).toContain(ZONE_MEDIAS)
    expect(section).toContain(`sudo install -d -o nginx -g nginx -m 0700 ${CHEMIN_CACHE} ${CHEMIN_CACHE_MEDIAS}`)
    expect(section).toContain('sudo nginx -t && sudo systemctl reload nginx')
    expect(section).not.toMatch(/systemctl restart nginx/)
    expect(section).toContain('x-cache-status: MISS')
    expect(section).toContain('x-cache-status: HIT')
    expect(section).toContain('BYPASS')
    expect(section).toContain('/_ipx/')
    expect(section).toContain('/_nuxt/')
    expect(section).toContain('/api/health')
    expect(section).toContain('Authorization')
    // Retour arrière : site d'avant restauré, nginx -t puis reload, vidage du CONTENU du dossier après contrôle du chemin.
    expect(section).toContain('jesuis-pro.conf.avant-cache')
    expect(section).toContain(`sudo find ${CHEMIN_CACHE} ${CHEMIN_CACHE_MEDIAS} -mindepth 1 -delete`)
    expect(section).toContain('proxy_cache_path')
    // Risques : photo supprimée, espace disque, secret.
    expect(section).toMatch(/Photo supprimée/)
    expect(section).toMatch(/Espace disque/)
    expect(section).toContain('max_size=1g')
    expect(section).toContain('deploy/verifier-cache-medias.sh')
    // Les fichiers installés sont ceux du dépôt.
    for (const f of ['brandself-cache-statique.conf', SNIPPET, 'brandself-medias-secret.conf']) expect(section).toContain(f)
  })
})
