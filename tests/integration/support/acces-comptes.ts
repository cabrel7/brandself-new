import { sql } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { createError } from 'h3'
import type { H3Event } from 'h3'
import { vi } from 'vitest'
import { db } from '../../../server/utils/db'
import { makePng } from '../../support/images'
import { createSession, createUser } from './fabriques'
import type { SessionRow, UserRow, VitrineRow } from './fabriques'
import { mediasService } from './modules'
import { evenement } from './notifications'
import { creerVitrinePubliee } from './services'

// Outillage des tests d'ACCÈS ENTRE COMPTES (IDOR) : deux comptes A et B, des handlers de route RÉELS
// (route -> Zod -> service -> vraie base), et la preuve que B ne lit, ne modifie, ne supprime et ne référence rien de A.
//
// Seule l'IDENTITÉ est simulée : `requireUserSession` (fourni à Nitro par le module d'authentification, absent sous Vitest)
// est remplacé par une fonction qui lit l'utilisateur dans un en-tête de la requête de test. Le contrôle d'AUTORISATION
// (propriété de la ressource) que ces tests doivent prouver reste intégralement réel : handler, validation Zod, service,
// requêtes SQL. L'authentification elle-même (401 sans session, cookie forgé) est prouvée en bout en bout par
// e2e/api/studio-auth.spec.ts (CA32).

const ENTETE_UTILISATEUR = 'x-test-user-id'
const ENTETE_SESSION = 'x-test-session-id'
const STATUT_NON_AUTHENTIFIE = 401
const STATUT_SANS_CONTENU = 204
const STATUT_INCONNU = -1

/** Simule l'identité fournie par le module d'authentification : 401 sans en-tête, sinon `{ user, session }`. */
export function installerIdentiteDeTest(): void {
  vi.stubGlobal('requireUserSession', async (event: H3Event) => {
    const userId = event.node.req.headers[ENTETE_UTILISATEUR]
    const sessionId = event.node.req.headers[ENTETE_SESSION]
    if (typeof userId !== 'string' || typeof sessionId !== 'string') {
      throw createError({ statusCode: STATUT_NON_AUTHENTIFIE, statusMessage: 'Unauthorized' })
    }
    return { user: { id: userId }, session: { id: sessionId } }
  })
}

export function retirerIdentiteDeTest(): void {
  vi.unstubAllGlobals()
}

/** Ce dont un appel a besoin : l'utilisateur et sa session (celle que `requireUserSession` renverrait). */
export interface Identite {
  user: { id: string }
  session: { id: string }
}

export interface Compte extends Identite {
  user: UserRow
  vitrine: VitrineRow
  session: SessionRow
}

/** Identité d'un utilisateur déjà créé (fabriques de l'agenda, par exemple) : une vraie ligne de session lui est ajoutée. */
export async function identiteDe(user: UserRow): Promise<Identite & { user: UserRow, session: SessionRow }> {
  return { user, session: await createSession(user.id) }
}

/** Compte complet : utilisateur, vitrine publiée (plan payant : les quotas ne sont pas l'objet de ces tests) et une session. */
export async function creerCompte(username: string): Promise<Compte> {
  const user = await createUser()
  const vitrine = await creerVitrinePubliee(user, username)
  const session = await createSession(user.id)
  return { user, vitrine, session }
}

type Handler = (event: H3Event) => unknown
const ROUTES = import.meta.glob<{ default: Handler }>('../../../server/api/**/*.ts')

const METHODES: Record<string, string> = { get: 'GET', post: 'POST', put: 'PUT', patch: 'PATCH', delete: 'DELETE' }

/** Réponse normalisée d'un handler : succès (statut + corps) ou erreur H3 (statut, code métier, message, données). */
export interface Reponse {
  status: number
  corps: unknown
  erreur?: { code: string | undefined, message: string, data: unknown }
}

export interface Appel {
  /** Paramètres de route (`[id]`, `[slug]`, `[username]`), tels que Nitro les place dans `event.context.params`. */
  params?: Record<string, string>
  corps?: unknown
  query?: string
  ip?: string
}

/**
 * Exécute le handler `server/api/<route>.ts` (ex. `studio/services/[id].put`) avec l'identité de `compte`
 * (`null` : aucune identité). Le chemin est une clé de `import.meta.glob` : une route renommée fait échouer le test.
 */
export async function appeler(compte: Identite | null, route: string, appel: Appel = {}): Promise<Reponse> {
  const charger = ROUTES[`../../../server/api/${route}.ts`]
  if (charger === undefined) throw new Error(`Route introuvable : server/api/${route}.ts`)
  const { default: handler } = await charger()

  const suffixe = route.slice(route.lastIndexOf('.') + 1)
  const methode = METHODES[suffixe]
  if (methode === undefined) throw new Error(`Méthode non déduite de la route : ${route}`)

  const entetes: Record<string, string> = {}
  if (compte !== null) {
    entetes[ENTETE_UTILISATEUR] = compte.user.id
    entetes[ENTETE_SESSION] = compte.session.id
  }
  const event = evenement({
    methode,
    chemin: `/api/${route}${appel.query ?? ''}`,
    corps: appel.corps === undefined ? undefined : JSON.stringify(appel.corps),
    entetes,
    ip: appel.ip,
  })
  event.context.params = appel.params

  try {
    const corps = await handler(event)
    return { status: event.node.res.statusCode, corps }
  } catch (erreur) {
    const h3 = erreur as { statusCode?: number, message?: string, data?: { code?: string } }
    return {
      status: h3.statusCode ?? STATUT_INCONNU,
      corps: undefined,
      erreur: { code: h3.data?.code, message: h3.message ?? '', data: h3.data },
    }
  }
}

/** Corps d'une réponse de succès, typé par l'appelant (le contrat de forme est prouvé ailleurs). */
export function corpsDe<T>(reponse: Reponse): T {
  if (reponse.erreur !== undefined) {
    throw new Error(`Réponse en erreur ${reponse.status} (${reponse.erreur.code ?? 'sans code'}) : ${reponse.erreur.message}`)
  }
  return reponse.corps as T
}

export const SANS_CONTENU = STATUT_SANS_CONTENU

/** Ligne complète (toutes colonnes) d'une table, sérialisée en JSON : base de comparaison « avant / après ». `null` si absente. */
export async function instantane(table: PgTable, id: string): Promise<unknown> {
  const resultat = await db.execute<{ ligne: unknown }>(sql`SELECT to_jsonb(t) AS ligne FROM ${table} t WHERE t.id = ${id}`)
  return resultat.rows[0]?.ligne ?? null
}

/** Nombre de lignes d'une table pour une vitrine (colonne `vitrine_id`). */
export async function compterDeLaVitrine(table: PgTable, vitrineId: string): Promise<number> {
  const resultat = await db.execute<{ n: string }>(sql`SELECT count(*)::text AS n FROM ${table} WHERE vitrine_id = ${vitrineId}`)
  return Number(resultat.rows[0]?.n ?? 0)
}

/** Nombre total d'événements d'e-mail transactionnel : une action refusée ne doit en produire aucun. */
export async function compterEmailsTransactionnels(): Promise<number> {
  const resultat = await db.execute<{ n: string }>(sql`SELECT count(*)::text AS n FROM emails_transactionnels`)
  return Number(resultat.rows[0]?.n ?? 0)
}

/** Image réelle (PNG traité par sharp, fichiers sur disque) téléversée par `userId`. */
export async function uploaderImage(userId: string): Promise<string> {
  const { uploadMedia } = await mediasService()
  return (await uploadMedia(userId, await makePng(300, 200))).id
}
