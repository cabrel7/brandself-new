import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import Redis from 'ioredis'
import { db, lireEnv, reinitialiserLimites } from './session'

// Helpers des e2e d'Explorer (annuaire public). Les données sont semées directement en base (la règle de visibilité d'Explorer
// exige photo, métier du catalogue, ville reconnue, accroche, service actif et `explorer_ouvert_le` : aucun parcours UI ne les produit).
// Isolation : tous les comptes semés ont une adresse `e2e-xp-<jeton>-<cle>@exemple.com` ; `purgerExplorer()` les supprime (cascade :
// vitrines, services, médias). Les catalogues (métiers, villes, pays) viennent de la migration 0039 et ne sont jamais modifiés.

export const PREFIXE_EMAIL = 'e2e-xp-'
const HEURE_MS = 3_600_000
const CLE_COMPTEURS = 'explorer:compteurs:v1'
/** Directive posée par Explorer sur une page qui ne doit pas être indexée (app/utils/explorer-seo.ts). */
export const NOINDEX_SUIVRE = 'noindex, follow'

/** PNG 1x1 : les médias semés n'ont pas de fichier sur disque, on les remplace pour éviter des 404 d'images dans la console. */
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

export const METIERS = {
  photographe: { id: 'cat-photographe', slug: 'photographe' },
  avocat: { id: 'cat-avocat', slug: 'avocat' },
  developpeurWeb: { id: 'cat-developpeur-web', slug: 'developpeur-web' },
} as const

export const VILLES = {
  douala: { id: 'ville-cm-douala', slug: 'douala', libelle: 'Douala' },
  yaounde: { id: 'ville-cm-yaounde', slug: 'yaounde', libelle: 'Yaoundé' },
  bafoussam: { id: 'ville-cm-bafoussam', slug: 'bafoussam', libelle: 'Bafoussam' },
} as const

export interface ServiceSeme {
  cle: string
  titre: string
  tarif: 'gratuit' | 'payant' | 'devis'
  /** Montant en francs (XAF) : obligatoire si `payant`. */
  prix?: number
}

export interface OptionsVitrine {
  jeton: string
  cle: string
  prenom: string
  nom: string
  metier: string
  metierId: string
  ville: (typeof VILLES)[keyof typeof VILLES]
  services: ServiceSeme[]
  publiee?: boolean
  exclue?: boolean
  /** Nom d'utilisateur imposé (ex. `demo-…`) ; sinon `usernameDe(jeton, cle)`. L'adresse e-mail reste dérivée du jeton : la purge la retrouve. */
  username?: string
}

export interface VitrineSemee {
  username: string
  prenom: string
  nom: string
  /** Chemin d'un service (`/username/services/slug`). */
  cheminsServices: string[]
}

export function usernameDe(jeton: string, cle: string): string {
  return `e2e-xp-${jeton}-${cle}`
}

export function jetonUnique(): string {
  return randomUUID().replaceAll('-', '').slice(0, 8)
}

/** Crée un compte, une photo, une vitrine et ses services. Explorable sauf si une option la retire. */
export async function semerVitrine(options: OptionsVitrine): Promise<VitrineSemee> {
  const pool = db()
  const userId = randomUUID()
  const mediaId = randomUUID()
  const vitrineId = randomUUID()
  const identifiant = usernameDe(options.jeton, options.cle)
  const username = options.username ?? identifiant
  await pool.query('INSERT INTO users (id, name, email, email_verified) VALUES ($1, $2, $3, true)', [
    userId,
    `${options.prenom} ${options.nom}`,
    `${identifiant}@exemple.com`,
  ])
  await pool.query('INSERT INTO medias (id, user_id, chemin, mime, taille, largeur, hauteur) VALUES ($1, $2, $3, $4, 1234, 100, 100)', [
    mediaId,
    userId,
    `${userId}/${mediaId}`,
    'image/webp',
  ])
  const maintenant = Date.now()
  await pool.query(
    `INSERT INTO vitrines (id, user_id, username, prenom, nom, metier, ville, pays, accroche, photo_media_id, publiee_le,
       explorer_metier_id, explorer_ville_id, explorer_ouvert_le, explorer_exclu_le, explorer_exclusion_motif)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'CM', $8, $9, $10, $11, $12, $13, $14, $15)`,
    [
      vitrineId, userId, username, options.prenom, options.nom, options.metier, options.ville.libelle,
      `Accroche de ${options.prenom} ${options.nom}`, mediaId,
      options.publiee === false ? null : new Date(maintenant - 24 * HEURE_MS),
      options.metierId, options.ville.id, new Date(maintenant - HEURE_MS),
      options.exclue === true ? new Date(maintenant - HEURE_MS) : null,
      options.exclue === true ? 'Exclusion de test e2e' : null,
    ],
  )
  const chemins: string[] = []
  for (const service of options.services) {
    const slug = `svc-${service.cle}`
    await pool.query(
      `INSERT INTO services (id, vitrine_id, slug, titre, type, duree_min, tarif, prix_montant, prix_devise, paiement_mode, actif)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)`,
      [
        randomUUID(), vitrineId, slug, service.titre,
        service.tarif === 'devis' ? 'devis' : 'rdv',
        service.tarif === 'devis' ? null : 60,
        service.tarif,
        service.tarif === 'payant' ? service.prix : null,
        service.tarif === 'payant' ? 'XAF' : null,
        service.tarif === 'payant' ? 'sur_place' : null,
      ],
    )
    chemins.push(`/${username}/services/${slug}`)
  }
  return { username, prenom: options.prenom, nom: options.nom, cheminsServices: chemins }
}

/**
 * Supprime tous les comptes semés par ces specs (cascade) et ISOLE Explorer : à appeler avant (reste d'une exécution interrompue) et après.
 * Une vitrine créée par l'API (autres specs) apparaît par défaut dans Explorer dès qu'elle est complète : sans fermeture, elle s'ajouterait aux
 * listes, aux groupes et aux compteurs attendus ici. Fermer l'apparition des autres vitrines n'affecte pas ces specs (aucune ne teste Explorer) ;
 * les vitrines semées plus loin par celles-ci posent leur propre date d'ouverture.
 */
export async function purgerExplorer(): Promise<void> {
  await db().query('DELETE FROM users WHERE email LIKE $1', [`${PREFIXE_EMAIL}%@exemple.com`])
  await db().query('UPDATE vitrines SET explorer_ouvert_le = NULL WHERE explorer_ouvert_le IS NOT NULL')
  await viderCachesExplorer()
}

/** Les compteurs d'Explorer sont en cache 120 s dans Redis : à vider après toute écriture, sinon sitemap et seuils sont périmés. */
export async function viderCachesExplorer(): Promise<void> {
  const redis = new Redis(lireEnv('REDIS_URL'), { maxRetriesPerRequest: 2 })
  try {
    await redis.del(CLE_COMPTEURS)
  } finally {
    redis.disconnect()
  }
  await reinitialiserLimites('explorer')
}

/** Clés de limite d'Explorer présentes dans Redis (`limite:explorer:<ip>`). */
export async function clesLimiteExplorer(): Promise<string[]> {
  const redis = new Redis(lireEnv('REDIS_URL'), { maxRetriesPerRequest: 2 })
  try {
    const cles: string[] = []
    let curseur = '0'
    do {
      const [suivant, lot] = await redis.scan(curseur, 'MATCH', 'limite:explorer:*', 'COUNT', '200')
      curseur = suivant
      cles.push(...lot)
    } while (curseur !== '0')
    return cles
  } finally {
    redis.disconnect()
  }
}

/** Sert une image valide à toute URL `/medias/...` (les médias semés n'existent pas sur disque). */
export async function servirImages(page: Page): Promise<void> {
  await page.route('**/medias/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG_1X1 }))
}

export interface EcouteConsole {
  erreurs: string[]
  avertissements: string[]
  exceptions: string[]
}

/** Écoute console et exceptions de la page. Les avertissements et erreurs sont comparés à des listes vides par les specs. */
export function ecouterConsole(page: Page): EcouteConsole {
  const ecoute: EcouteConsole = { erreurs: [], avertissements: [], exceptions: [] }
  page.on('console', (message) => {
    if (message.type() === 'error') ecoute.erreurs.push(`${message.text()} @ ${message.location().url}`)
    if (message.type() === 'warning') ecoute.avertissements.push(message.text())
  })
  page.on('pageerror', (erreur) => ecoute.exceptions.push(erreur.message))
  return ecoute
}

/** Directives `<meta name="robots">` de la page (peut y en avoir plusieurs selon la configuration du site). */
export async function directivesRobots(page: Page): Promise<string[]> {
  return page.locator('meta[name="robots"]').evaluateAll((elements) => elements.map((element) => element.getAttribute('content') ?? ''))
}

export async function canoniqueChemin(page: Page): Promise<string> {
  const href = await page.locator('link[rel="canonical"]').first().getAttribute('href')
  expect(href, 'lien canonique présent').not.toBeNull()
  return new URL(href ?? '').pathname
}

/** `24 999 XAF` : Intl insère des espaces insécables ; on normalise avant de comparer. */
export function espacesNormaux(texte: string): string {
  return texte.replace(/[\s\u00a0\u202f]+/g, ' ').trim()
}
