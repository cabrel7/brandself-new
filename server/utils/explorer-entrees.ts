import { getQuery, getRouterParams } from 'h3'
import type { H3Event } from 'h3'
import type { z } from 'zod'
import { cheminNormalise } from '../../shared/admin'
import type { ErrorCode } from '../../shared/erreurs'
import { EXPLORER_CHEMIN, EXPLORER_CHEMIN_PROFESSIONNELS, EXPLORER_CHEMIN_REALISATIONS, EXPLORER_CHEMIN_SERVICES } from '../../shared/explorer'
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
 * Une connexion externe a toujours une adresse (nginx joint Nitro en TCP sur 127.0.0.1) : un appel DIRECT à l'API est toujours limité. Mais une page HTML demandée de
 * l'extérieur lit l'API par cet appel interne, donc hors limite : c'est `server/middleware/explorer-pages-limite.ts` qui la borne, à l'entrée.
 */
export function ipALimiter(event: H3Event): string | null {
  const adresse = event.node.req.socket.remoteAddress
  return adresse === undefined || adresse === '' ? null : getClientIp(event)
}

const PAGES_LIMITEES: ReadonlySet<string> = new Set([
  `${EXPLORER_CHEMIN}/recherche`, EXPLORER_CHEMIN_SERVICES, EXPLORER_CHEMIN_PROFESSIONNELS, EXPLORER_CHEMIN_REALISATIONS,
])
/** Données d'une page, que Nuxt rend comme la page elle-même. */
const SUFFIXE_DONNEES = '/_payload.json'

/**
 * Page HTML de liste AVEC une chaîne de requête : chaque appel lance son SQL. Sans paramètre, la page est la même pour tous (c'est elle que les robots parcourent) :
 * jamais limitée. `chemin` : `event.path`, dans n'importe quelle écriture (casse, `//`, encodage, barre finale).
 */
export function estPageExplorerALimiter(methode: string, chemin: string): boolean {
  if (methode !== 'GET' && methode !== 'HEAD') return false
  const debut = chemin.indexOf('?')
  if (debut === -1 || debut === chemin.length - 1) return false
  const normalise = cheminNormalise(chemin)
  if (normalise === null) return false
  return PAGES_LIMITEES.has(normalise.endsWith(SUFFIXE_DONNEES) ? normalise.slice(0, -SUFFIXE_DONNEES.length) : normalise)
}
