// SEO : une réponse d'erreur (4xx, 5xx) ne porte jamais `X-Robots-Tag: index…`. `@nuxtjs/robots` pose l'en-tête au DÉBUT de
// la requête (middleware), avant que le statut soit connu ; une page 404 rendue par Nuxt héritait donc de « index, follow ».
//
// Pourquoi pas un hook `beforeResponse` (première version, sans aucun effet en production) : sur une erreur, h3 1.15 appelle
// `onError` (le gestionnaire d'erreurs de Nuxt, qui rend la page puis l'ENVOIE lui-même), constate `event.handled` et sort
// SANS appeler `onBeforeResponse` (node_modules/h3/dist/index.mjs, `toNodeListener`). Aucun hook Nitro ne passe après l'envoi.
//
// Garde retenue : à la requête, `writeHead` de la réponse Node est enveloppée. Node l'appelle toujours (explicitement ou via
// `end()`, `_implicitHeader`) juste avant d'écrire les en-têtes : le statut final est connu et l'en-tête encore modifiable.
// Les réponses 2xx/3xx ne sont pas touchées.
import type { H3Event } from 'h3'
import type { ServerResponse } from 'node:http'

const STATUT_ERREUR_MIN = 400
const ENTETE_ROBOTS = 'x-robots-tag'
export const DIRECTIVE_ROBOTS_ERREUR = 'noindex'

/** Directive à poser sur la réponse, ou `null` si elle est correcte (succès, ou erreur déjà `noindex`). */
export function directiveRobotsErreur(statut: number, entete: string | number | string[] | undefined): string | null {
  if (statut < STATUT_ERREUR_MIN) return null
  const actuelle = Array.isArray(entete) ? entete.join(', ') : String(entete ?? '')
  return /\bnoindex\b|\bnone\b/i.test(actuelle) ? null : DIRECTIVE_ROBOTS_ERREUR
}

const MARQUE_GARDE = Symbol.for('brandself:robots-erreurs')
type EcrireEntetes = (...args: unknown[]) => ServerResponse
interface ReponseGardee extends ServerResponse { [MARQUE_GARDE]?: true }

/** `writeHead(statut, message?, entetes?)` : le statut est le premier argument s'il est numérique, sinon celui de la réponse. */
function statutFinal(res: ServerResponse, args: unknown[]): number {
  const [premier] = args
  return typeof premier === 'number' ? premier : res.statusCode
}

/** En-têtes passés en argument de `writeHead` (objet), qui l'emportent sur `setHeader` : on y force l'éventuel x-robots-tag. */
function forcerEnteteRobotsDesArguments(args: unknown[]): void {
  for (const argument of args) {
    if (typeof argument !== 'object' || argument === null || Array.isArray(argument)) continue
    for (const cle of Object.keys(argument)) {
      if (cle.toLowerCase() === ENTETE_ROBOTS) Reflect.set(argument, cle, DIRECTIVE_ROBOTS_ERREUR)
    }
  }
}

/** Enveloppe `writeHead` de la réponse (une seule fois) : toute réponse >= 400 part avec `X-Robots-Tag: noindex`. */
export function garderEnteteRobotsDesErreurs(res: ServerResponse): void {
  const reponse = res as ReponseGardee
  if (reponse[MARQUE_GARDE] || typeof res.writeHead !== 'function') return
  reponse[MARQUE_GARDE] = true
  const origine = res.writeHead.bind(res) as EcrireEntetes
  res.writeHead = ((...args: unknown[]) => {
    const directive = directiveRobotsErreur(statutFinal(res, args), res.getHeader(ENTETE_ROBOTS))
    if (directive !== null) {
      forcerEnteteRobotsDesArguments(args)
      res.setHeader(ENTETE_ROBOTS, directive)
    }
    return origine(...args)
  }) as ServerResponse['writeHead']
}

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event: H3Event) => {
    garderEnteteRobotsDesErreurs(event.node.res)
  })
})
