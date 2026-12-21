// Reconnaissance de la plateforme d'un lien, pour la pastille de la page publique (/@username).
// Fonction pure, sans effet de bord : partagée entre l'interface et les tests.
import { hoteUrl, LIEN_RESEAUX } from './liens'
import type { LienType } from './liens'

export const PLATEFORME_CLES = [
  'whatsapp',
  'linkedin',
  'instagram',
  'facebook',
  'youtube',
  'tiktok',
  'x',
  'telegram',
  'email',
  'telephone',
] as const
export type PlateformeCle = (typeof PLATEFORME_CLES)[number]

/** Domaines reconnus en plus de ceux des réseaux de `LIEN_RESEAUX` (liens libres). */
const DOMAINES_SUPPLEMENTAIRES: readonly { cle: PlateformeCle; domaines: readonly string[] }[] = [
  { cle: 'whatsapp', domaines: ['wa.me', 'whatsapp.com'] },
  { cle: 'telegram', domaines: ['t.me', 'telegram.me', 'telegram.org'] },
  { cle: 'facebook', domaines: ['fb.com'] },
]

function hoteCorrespond(hote: string, domaines: readonly string[]): boolean {
  return domaines.some((domaine) => hote === domaine || hote.endsWith(`.${domaine}`))
}

function estPlateformeConnue(valeur: string | null): valeur is PlateformeCle {
  return valeur !== null && (PLATEFORME_CLES as readonly string[]).includes(valeur)
}

function plateformeDepuisHote(url: string): PlateformeCle | null {
  if (url.startsWith('mailto:')) return 'email'
  if (url.startsWith('tel:')) return 'telephone'
  const hote = hoteUrl(url)
  if (!hote) return null
  const reseau = LIEN_RESEAUX.find((candidat) => hoteCorrespond(hote, candidat.domaines))
  if (reseau && estPlateformeConnue(reseau.id)) return reseau.id
  const supplement = DOMAINES_SUPPLEMENTAIRES.find((candidat) => hoteCorrespond(hote, candidat.domaines))
  return supplement?.cle ?? null
}

export interface LienPlateformeSource {
  type: LienType
  plateforme: string | null
  url: string
}

/**
 * Clé de plateforme d'un lien, ou `null` (lien libre inconnu, page interne de la vitrine).
 * Le type construit par le serveur prime ; pour un lien `libre` (ou un réseau sans plateforme),
 * la plateforme est déduite du nom de domaine de l'URL.
 */
export function plateformeDuLien({ type, plateforme, url }: LienPlateformeSource): PlateformeCle | null {
  switch (type) {
    case 'whatsapp':
      return 'whatsapp'
    case 'email':
      return 'email'
    case 'telephone':
      return 'telephone'
    case 'vitrine':
      return null
    case 'reseau':
      if (estPlateformeConnue(plateforme)) return plateforme
      return plateformeDepuisHote(url)
    case 'libre':
      return plateformeDepuisHote(url)
  }
}

// ---------------------------------------------------------------------------
// Profils sociaux publics (schema.org `sameAs`)
// ---------------------------------------------------------------------------

/** Plateformes dont un profil public peut être déclaré en `sameAs` (jamais whatsapp, e-mail, téléphone). */
export const PLATEFORMES_PROFIL_PUBLIC = ['linkedin', 'instagram', 'facebook', 'youtube', 'tiktok', 'x', 'telegram'] as const
export type PlateformeProfilPublic = (typeof PLATEFORMES_PROFIL_PUBLIC)[number]

/** Borne du nombre de profils déclarés (`sameAs`). */
export const PROFILS_SOCIAUX_MAX = 10

/** Raccourcisseurs et domaines institutionnels : ne désignent pas un profil. */
const HOTES_NON_PROFIL: readonly string[] = ['lnkd.in', 'instagr.am', 'fb.me', 'fb.com', 'youtu.be', 'telegram.org']

export interface ProfilSocialPublic {
  plateforme: PlateformeProfilPublic
  url: string
}

export interface ProfilSocialSource {
  type: string
  url: string
}

function estPlateformeProfil(valeur: PlateformeCle | null): valeur is PlateformeProfilPublic {
  return valeur !== null && (PLATEFORMES_PROFIL_PUBLIC as readonly string[]).includes(valeur)
}

/** URL https valide d'un profil (chemin non vide, sans identifiants), ou null. */
function urlProfilHttps(brute: string): URL | null {
  try {
    const url = new URL(brute.trim())
    if (url.protocol !== 'https:' || url.username !== '' || url.password !== '') return null
    if (url.pathname.replace(/\/+$/, '') === '') return null
    return url
  } catch {
    return null
  }
}

/**
 * Profils sociaux qu'un professionnel affiche publiquement : liens de type `reseau` ou `libre` (déjà filtrés
 * sur `actif` par l'appelant) dont l'URL est https, d'une plateforme de la liste blanche, dédoublonnés,
 * dans l'ordre d'affichage, bornés à `PROFILS_SOCIAUX_MAX`.
 */
export function profilsSociauxPublics(liens: readonly ProfilSocialSource[]): ProfilSocialPublic[] {
  const vus = new Set<string>()
  const profils: ProfilSocialPublic[] = []
  for (const lien of liens) {
    if (profils.length >= PROFILS_SOCIAUX_MAX) break
    if (lien.type !== 'reseau' && lien.type !== 'libre') continue
    const url = urlProfilHttps(lien.url)
    if (!url) continue
    if (HOTES_NON_PROFIL.includes(url.hostname.replace(/^www\./, ''))) continue
    const plateforme = plateformeDuLien({ type: lien.type === 'reseau' ? 'reseau' : 'libre', plateforme: null, url: url.href })
    if (!estPlateformeProfil(plateforme)) continue
    const cle = `${url.hostname.replace(/^www\./, '')}${url.pathname.replace(/\/+$/, '')}`.toLowerCase()
    if (vus.has(cle)) continue
    vus.add(cle)
    profils.push({ plateforme, url: lien.url.trim() })
  }
  return profils
}
