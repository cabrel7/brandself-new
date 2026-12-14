// SEO : une réponse d'erreur (4xx, 5xx) ne porte jamais `X-Robots-Tag: index…`. `@nuxtjs/robots` pose l'en-tête au DÉBUT de la
// requête (middleware), avant que le statut soit connu ; une page 404 rendue par Nuxt héritait donc de « index, follow ».
// Le hook `beforeResponse` passe en dernier : le statut final est connu, l'en-tête est ramené à `noindex` si besoin.
// Les réponses 2xx/3xx ne sont pas touchées.
import type { H3Event } from 'h3'

const STATUT_ERREUR_MIN = 400
const ENTETE_ROBOTS = 'x-robots-tag'
export const DIRECTIVE_ROBOTS_ERREUR = 'noindex'

/** Directive à poser sur la réponse, ou `null` si elle est correcte (succès, ou erreur déjà `noindex`). */
export function directiveRobotsErreur(statut: number, entete: string | number | string[] | undefined): string | null {
  if (statut < STATUT_ERREUR_MIN) return null
  const actuelle = Array.isArray(entete) ? entete.join(', ') : String(entete ?? '')
  return /\bnoindex\b|\bnone\b/i.test(actuelle) ? null : DIRECTIVE_ROBOTS_ERREUR
}

// `@nuxtjs/robots` pose son en-tête sur `event.res.headers` (couche d'en-têtes fusionnée dans la réponse APRÈS ce hook) :
// écrire seulement sur `event.node.res` ne suffit pas, l'en-tête « index » revenait (constaté en production). On lit et on
// écrit donc sur les deux couches.
interface CoucheEntetes { headers?: Headers }

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('beforeResponse', (event: H3Event) => {
    const res = event.node.res
    if (res.headersSent) return
    const couche = (event as unknown as { res?: CoucheEntetes }).res?.headers
    const actuelle = couche?.get(ENTETE_ROBOTS) ?? res.getHeader(ENTETE_ROBOTS)
    const directive = directiveRobotsErreur(res.statusCode, actuelle)
    if (directive === null) return
    res.setHeader(ENTETE_ROBOTS, directive)
    couche?.set(ENTETE_ROBOTS, directive)
  })
})
