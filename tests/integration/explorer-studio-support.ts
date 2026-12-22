// Explorer v1, côté studio : fabrique de comptes et appel des routes `/api/studio/explorer/**` (handlers Nitro RÉELS, base et Redis réels).
// Seule l'IDENTITÉ est simulée (`requireUserSession`, comme tests/integration/support/acces-comptes.ts) : la propriété de la vitrine,
// la validation Zod, le service et les requêtes SQL restent intégralement réels. L'authentification elle-même (401 sans session) est
// vérifiée ici par l'absence d'identité fournie au handler.
import { eq } from 'drizzle-orm'
import type { H3Event } from 'h3'
import { db } from '../../server/utils/db'
import { vitrines } from '../../shared/db/schema'
import { createSession, createUser } from './support/fabriques'
import { evenement } from './support/notifications'
import { creerVitrineExplorable } from './explorer-api-support'
import type { VitrineCreee, VitrineExplorableOptions } from './explorer-api-support'

const ENTETE_UTILISATEUR = 'x-test-user-id'
const ENTETE_SESSION = 'x-test-session-id'

export interface IdentiteStudio {
  user: { id: string }
  session: { id: string }
}

/** Compte du studio : identité de la session + vitrine Explorer complète (une option retire ou change un critère). */
export interface CompteStudio extends IdentiteStudio {
  vitrine: VitrineCreee
}

export async function creerCompteExplorer(options: VitrineExplorableOptions = {}): Promise<CompteStudio> {
  const vitrine = await creerVitrineExplorable(options)
  const session = await createSession(vitrine.userId)
  return { user: { id: vitrine.userId }, session: { id: session.id }, vitrine }
}

/** Compte authentifié SANS vitrine (VITRINE_INTROUVABLE attendu). */
export async function creerCompteSansVitrine(): Promise<IdentiteStudio> {
  const user = await createUser()
  const session = await createSession(user.id)
  return { user: { id: user.id }, session: { id: session.id } }
}

type Handler = (event: H3Event) => unknown
const ROUTES = import.meta.glob<{ default: Handler }>('../../server/api/studio/**/*.ts')

export type Methode = 'GET' | 'PUT' | 'POST' | 'DELETE'

export interface ReponseStudio {
  status: number
  corps: unknown
  code: string | undefined
  /** Données de l'erreur H3 (`motif`, `champs`…) ; undefined en cas de succès. */
  data: Record<string, unknown> | undefined
  entetes: { cacheControl: string | undefined, retryAfter: string | undefined }
}

export interface OptionsAppel {
  corps?: unknown
  /** Chaîne de requête, avec le `?` initial. */
  query?: string
  params?: Record<string, string>
}

/**
 * Appelle la route `server/api/studio/<chemin>` (ex. `explorer`, `explorer/metier`, `vitrine`). Le fichier est cherché sous la forme
 * `<chemin>/index.<methode>.ts` puis `<chemin>.<methode>.ts` : une route absente fait échouer le test (« route introuvable »).
 * `identite` = null : aucune session (401 attendu).
 */
export async function appelerStudio(identite: IdentiteStudio | null, methode: Methode, chemin: string, options: OptionsAppel = {}): Promise<ReponseStudio> {
  const suffixe = methode.toLowerCase()
  const candidats = [`studio/${chemin}/index.${suffixe}`, `studio/${chemin}.${suffixe}`]
  const cle = candidats.map((c) => `../../server/api/${c}.ts`).find((c) => ROUTES[c] !== undefined)
  const charger = cle === undefined ? undefined : ROUTES[cle]
  if (charger === undefined) throw new Error(`Route introuvable : ${methode} /api/studio/${chemin} (fichier cherché : ${candidats.map((c) => `server/api/${c}.ts`).join(' ou ')})`)
  const { default: handler } = await charger()

  const entetes: Record<string, string> = {}
  if (identite !== null) {
    entetes[ENTETE_UTILISATEUR] = identite.user.id
    entetes[ENTETE_SESSION] = identite.session.id
  }
  const event = evenement({
    methode,
    chemin: `/api/studio/${chemin}${options.query ?? ''}`,
    corps: options.corps === undefined ? undefined : JSON.stringify(options.corps),
    entetes,
  })
  event.context.params = options.params
  const lire = (nom: string): string | undefined => {
    const valeur = event.node.res.getHeader(nom)
    return valeur === undefined ? undefined : String(valeur)
  }
  try {
    const corps = await handler(event)
    return { status: event.node.res.statusCode, corps, code: undefined, data: undefined, entetes: { cacheControl: lire('cache-control'), retryAfter: lire('retry-after') } }
  } catch (erreur) {
    const h3 = erreur as { statusCode?: number, data?: Record<string, unknown> & { code?: string } }
    const code = typeof h3.data?.code === 'string' ? h3.data.code : undefined
    return { status: h3.statusCode ?? -1, corps: undefined, code, data: h3.data, entetes: { cacheControl: lire('cache-control'), retryAfter: lire('retry-after') } }
  }
}

/** Ligne complète de la vitrine (toutes colonnes). */
export async function ligneVitrine(id: string): Promise<typeof vitrines.$inferSelect> {
  const [ligne] = await db.select().from(vitrines).where(eq(vitrines.id, id))
  if (ligne === undefined) throw new Error(`Vitrine ${id} introuvable`)
  return ligne
}

export const MS_PAR_JOUR = 86_400_000
/** Tolérance entre l'horloge du test et celle de l'application (même machine : large, jamais flaky). */
export const TOLERANCE_MS = 5_000

export function attendre(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
