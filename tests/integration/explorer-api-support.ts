// Explorer v1 : fabrique et appels de routes partagés par les tests d'intégration de l'API publique (base et Redis réels).
import { randomUUID } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { afterEach, beforeEach } from 'vitest'
import { db } from '../../server/utils/db'
import { redis } from '../../server/utils/redis'
import { pays, services, users, vitrines } from '../../shared/db/schema'
import { EXPLORER_COMPTEURS_CLE } from '../../shared/explorer'
import { fakeEvent } from '../support/h3'
import { appeler } from './support/notifications'
import type { ReponseHandler } from './support/notifications'
import { createUser, insertMediaRow } from './support/fabriques'

const HEURE_MS = 3_600_000
/** Ouverts par les migrations 0039 et 0041 (France). */
const PAYS_OUVERTS = ['CM', 'CI', 'SN', 'GA', 'CG', 'BJ', 'FR']

/**
 * Les catalogues (pays ouverts, catégories) viennent de la migration : le nettoyage commun ne les rétablit pas. Un test qui ferme un pays ou
 * désactive une catégorie ne doit rien laisser aux suivants (ni aux autres fichiers du même worker) : état de migration rétabli autour de chaque test.
 */
async function retablirCatalogues(): Promise<void> {
  await db.execute(sql`UPDATE pays SET explorer_ouvert = (code IN (${sql.join(PAYS_OUVERTS.map((c) => sql`${c}`), sql`, `)}))`)
  await db.execute(sql`UPDATE explorer_categories SET actif = true WHERE NOT actif`)
  await redis.del(EXPLORER_COMPTEURS_CLE)
}
beforeEach(retablirCatalogues)
afterEach(retablirCatalogues)

export interface VitrineExplorableOptions {
  username?: string
  metierId?: string | null
  villeId?: string | null
  ville?: string | null
  pays?: string | null
  prenom?: string
  nom?: string
  metier?: string
  accroche?: string | null
  photo?: boolean
  service?: boolean | 'inactif'
  ouvertLe?: Date | null
  excluLe?: Date | null
  publiee?: boolean
  blocageAdmin?: boolean
  suspendu?: boolean
  updatedAt?: Date
  email?: string
  telephone?: string
  whatsapp?: string
}

export interface VitrineCreee { id: string, userId: string, username: string }

/** Vitrine COMPLÈTE et ouverte à Explorer (Cardiologue à Douala) ; chaque option retire ou change un critère. */
export async function creerVitrineExplorable(options: VitrineExplorableOptions = {}): Promise<VitrineCreee> {
  const user = await createUser(options.suspendu === true ? { banned: true } : {})
  const media = options.photo === false ? null : await insertMediaRow(user.id)
  const id = randomUUID()
  const username = options.username ?? `pro-${randomUUID().slice(0, 8)}`
  await db.insert(vitrines).values({
    id,
    userId: user.id,
    username,
    titre: 'dr',
    prenom: options.prenom ?? 'Cabrel',
    nom: options.nom ?? 'Nguesso',
    metier: options.metier ?? 'Cardiologue',
    ville: options.ville === undefined ? 'Douala' : options.ville,
    pays: options.pays === undefined ? 'CM' : options.pays,
    accroche: options.accroche === undefined ? 'Votre cœur entre de bonnes mains.' : options.accroche,
    photoMediaId: media?.id ?? null,
    emailContact: options.email ?? 'secret-contact@example.test',
    telephone: options.telephone ?? '+237600000000',
    whatsapp: options.whatsapp ?? '+237611111111',
    publieeLe: options.publiee === false ? null : new Date(Date.now() - 24 * HEURE_MS),
    blocageAdmin: options.blocageAdmin === true,
    blocageMotif: options.blocageAdmin === true ? 'Motif de blocage de test' : null,
    explorerMetierId: options.metierId === undefined ? 'cat-cardiologue' : options.metierId,
    explorerVilleId: options.villeId === undefined ? 'ville-cm-douala' : options.villeId,
    explorerOuvertLe: options.ouvertLe === undefined ? new Date(Date.now() - HEURE_MS) : options.ouvertLe,
    explorerExcluLe: options.excluLe ?? null,
    explorerExclusionMotif: options.excluLe === undefined || options.excluLe === null ? null : 'Motif d’exclusion de test',
    updatedAt: options.updatedAt ?? new Date(),
  })
  if (options.service !== false) {
    await db.insert(services).values({
      id: randomUUID(), vitrineId: id, slug: `service-${randomUUID().slice(0, 8)}`, titre: 'Consultation', type: 'rdv', dureeMin: 30, tarif: 'gratuit',
      actif: options.service !== 'inactif',
    })
  }
  return { id, userId: user.id, username }
}

/** Les compteurs sont mis en cache 120 s dans Redis (non vidé par le nettoyage commun) : à vider avant de relire après une écriture. */
export async function viderCompteurs(): Promise<void> {
  await redis.del(EXPLORER_COMPTEURS_CLE)
}

export async function fermerPays(code: string): Promise<void> {
  await db.update(pays).set({ explorerOuvert: false }).where(eq(pays.code, code))
  await viderCompteurs()
}

export async function rouvrirPays(code: string): Promise<void> {
  await db.update(pays).set({ explorerOuvert: true }).where(eq(pays.code, code))
  await viderCompteurs()
}

export async function desactiverCategorie(id: string): Promise<void> {
  await db.execute(sql`UPDATE explorer_categories SET actif = false WHERE id = ${id}`)
  await viderCompteurs()
}

export async function reactiverCategorie(id: string): Promise<void> {
  await db.execute(sql`UPDATE explorer_categories SET actif = true WHERE id = ${id}`)
  await viderCompteurs()
}

export async function suspendreUtilisateur(userId: string, banni: boolean): Promise<void> {
  await db.update(users).set({ banned: banni }).where(eq(users.id, userId))
}

export type Route = 'accueil' | 'categories' | 'lieux-pays' | 'lieux-ville' | 'recherche' | 'professionnels' | 'services' | 'realisations' | 'sitemap'

const CHARGEURS = {
  accueil: () => import('../../server/api/explorer/accueil.get'),
  categories: () => import('../../server/api/explorer/categories/[slug].get'),
  'lieux-pays': () => import('../../server/api/explorer/lieux/[pays]/index.get'),
  'lieux-ville': () => import('../../server/api/explorer/lieux/[pays]/[ville].get'),
  recherche: () => import('../../server/api/explorer/recherche.get'),
  professionnels: () => import('../../server/api/explorer/professionnels.get'),
  services: () => import('../../server/api/explorer/services.get'),
  realisations: () => import('../../server/api/explorer/realisations.get'),
  sitemap: () => import('../../server/api/__sitemap__/explorer.get'),
} as const

export interface OptionsAppel {
  /**
   * Adresse du socket. Absente = appel INTERNE de Nitro (rendu serveur d'une page : `$fetch` local) : le socket simulé de
   * `node-mock-http` a `remoteAddress === ''` (chaîne vide, pas `undefined` : prouvé par tests/unit/explorer-limite-interne.test.ts).
   */
  ip?: string
  entetes?: Record<string, string>
}

/** Appelle le handler Nitro RÉEL de la route (événement h3 réel, base et Redis réels). */
export async function appelerExplorer(route: Route, params: Record<string, string> = {}, query: Record<string, string> = {}, options: OptionsAppel = {}): Promise<ReponseHandler> {
  const { default: handler } = await CHARGEURS[route]()
  const qs = new URLSearchParams(query).toString()
  const event = fakeEvent({ url: `/api/explorer/${route}${qs === '' ? '' : `?${qs}`}`, params, headers: options.entetes })
  Object.defineProperty(event.node.req.socket, 'remoteAddress', { value: options.ip ?? '', configurable: true })
  return appeler(handler, event)
}
