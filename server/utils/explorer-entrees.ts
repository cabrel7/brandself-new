import { getQuery, getRouterParams } from 'h3'
import type { H3Event } from 'h3'
import type { z } from 'zod'
import type { ErrorCode } from '../../shared/erreurs'
import { getClientIp } from './client-ip'
import { NotFoundError, UnprocessableError } from '../exceptions/http'

/** Paramètre de chemin d'Explorer : une valeur mal formée désigne une page qui n'existe pas (404), pas une erreur de saisie. */
export function lireParamsExplorer<S extends z.ZodType>(event: H3Event, schema: S, introuvable: ErrorCode): z.output<S> {
  const lu = schema.safeParse(getRouterParams(event, { decode: true }))
  if (!lu.success) throw new NotFoundError(introuvable)
  return lu.data
}

/** Paramètres de requête d'Explorer (`?q=`, `?page=`) : invalides = 422 `RECHERCHE_INVALIDE`, sans détail. */
export function lireQueryExplorer<S extends z.ZodType>(event: H3Event, schema: S): z.output<S> {
  const lu = schema.safeParse(getQuery(event))
  if (!lu.success) throw new UnprocessableError('RECHERCHE_INVALIDE')
  return lu.data
}

/**
 * Adresse à limiter, ou `null` pour un appel interne de Nitro (rendu serveur), jamais limité.
 * Le `$fetch` interne de Nitro passe par `node-mock-http`, dont le socket simulé a `remoteAddress === ''` (chaîne vide) :
 * sans ce cas, toutes les pages rendues côté serveur partageraient la clé `inconnue` et le robot de Google suffirait à
 * déclencher des 429 pour tout le monde. `undefined` (socket détruit) est traité de même : le client ne reçoit rien.
 * Une connexion externe a toujours une adresse (nginx joint Nitro en TCP sur 127.0.0.1) : la limite reste inévitable.
 */
export function ipALimiter(event: H3Event): string | null {
  const adresse = event.node.req.socket.remoteAddress
  return adresse === undefined || adresse === '' ? null : getClientIp(event)
}
