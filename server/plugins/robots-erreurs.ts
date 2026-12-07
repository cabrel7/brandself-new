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

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('beforeResponse', (event: H3Event) => {
    const res = event.node.res
    if (res.headersSent) return
    const directive = directiveRobotsErreur(res.statusCode, res.getHeader(ENTETE_ROBOTS))
    if (directive !== null) res.setHeader(ENTETE_ROBOTS, directive)
  })
})
