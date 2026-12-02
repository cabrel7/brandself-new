import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Cohérence de la bascule noindex -> indexable (docs/deploiement-test.md §16). Lit les fichiers du dépôt : un renommage de la ligne
// nginx, de l'hôte ou du titre de la section casse ce test au lieu de laisser la procédure mentir.

const RACINE = resolve(__dirname, '..', '..')
const lire = (chemin: string): string => readFileSync(resolve(RACINE, chemin), 'utf8')

const CONF_NGINX = 'deploy/nginx/jesuis-pro.conf.example'
const DOC_DEPLOIEMENT = 'docs/deploiement-test.md'
const SCRIPT_LANCEMENT = 'deploy/verifier-lancement.sh'

const LIGNE_NOINDEX = 'add_header X-Robots-Tag "noindex, nofollow" always;'
const TITRE_BASCULE = '## 16. Bascule noindex -> indexable (lancement)'
const HOTE_SITE = 'jesuis.pro'
const HOTE_ADMIN = 'admin.jesuis.pro'

/** Corps (accolades comprises) du bloc `server` dont le `server_name` est exactement `hote`. */
function blocServer(conf: string, hote: string): string {
  const lignes = conf.split('\n')
  const indexNom = lignes.findIndex((l) => l.trim() === `server_name ${hote};`)
  if (indexNom === -1) throw new Error(`server_name ${hote}; introuvable dans ${CONF_NGINX}`)
  let debut = indexNom
  while (debut >= 0 && !/^server\s*\{/.test(lignes[debut] ?? '')) debut--
  if (debut < 0) throw new Error(`début du bloc server de ${hote} introuvable`)
  let profondeur = 0
  const corps: string[] = []
  for (let i = debut; i < lignes.length; i++) {
    const ligne = lignes[i] ?? ''
    const code = ligne.replace(/#.*$/, '')
    profondeur += (code.match(/\{/g) ?? []).length - (code.match(/\}/g) ?? []).length
    corps.push(ligne)
    if (profondeur === 0) break
  }
  return corps.join('\n')
}

/** Lignes de directives (hors commentaires) d'un bloc qui portent l'en-tête noindex. */
const directivesNoindex = (bloc: string): string[] =>
  bloc
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !l.startsWith('#') && l === LIGNE_NOINDEX)

describe('bascule noindex -> indexable : cohérence nginx / documentation / script', () => {
  const conf = lire(CONF_NGINX)
  const doc = lire(DOC_DEPLOIEMENT)

  it('le bloc du site porte exactement un en-tête noindex (état de préproduction documenté)', () => {
    const bloc = blocServer(conf, HOTE_SITE)
    expect(directivesNoindex(bloc)).toHaveLength(1)
  })

  it("le bloc de l'administration porte son propre en-tête noindex, distinct de celui du site", () => {
    const bloc = blocServer(conf, HOTE_ADMIN)
    expect(directivesNoindex(bloc)).toHaveLength(1)
    expect(blocServer(conf, HOTE_SITE)).not.toBe(bloc)
  })

  it("le bloc de redirection www ne porte pas l'en-tête (réponse 301 sans corps)", () => {
    expect(directivesNoindex(blocServer(conf, `www.${HOTE_SITE}`))).toHaveLength(0)
  })

  it('la documentation de bascule existe et cite exactement la ligne à retirer', () => {
    expect(doc).toContain(TITRE_BASCULE)
    const section = doc.slice(doc.indexOf(TITRE_BASCULE))
    expect(section).toContain(LIGNE_NOINDEX)
    expect(section).toContain('NUXT_PUBLIC_SITE_ENV=production')
    expect(section).toContain('sudo nginx -t && sudo systemctl reload nginx')
    expect(section).toContain('deploy/verifier-lancement.sh https://jesuis.pro --attendu indexable')
    expect(section).toContain('sitemap_index.xml')
  })

  it("le commentaire du fichier nginx renvoie à la procédure et le journal enregistre l'agent utilisateur", () => {
    expect(conf).toContain('docs/deploiement-test.md')
    const format = conf.split('\n').find((l) => l.startsWith('log_format jesuis_pro '))
    expect(format).toBeDefined()
    expect(format).toContain('"$http_user_agent"')
    expect(format).toContain('rt=$request_time')
    expect(format).toContain('urt=$upstream_response_time')
    // Donnée personnelle minimale : ni cookie, ni Authorization, ni référent dans le format.
    expect(format).not.toMatch(/\$http_(cookie|authorization|referer)/)
  })

  it("le script de vérification existe, est strict et ne lit ni n'envoie de secret", () => {
    const script = lire(SCRIPT_LANCEMENT)
    expect(script).toContain('set -euo pipefail')
    expect(script).not.toMatch(/-X\s+POST|--data|--user|-u\s|Authorization|password|MOT_DE_PASSE/i)
  })
})
