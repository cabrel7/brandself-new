// Explorer v1 : limites de requêtes publiques, par minute et par adresse IP. L'une est partagée par toutes les routes `/api/explorer/**`, l'autre par les pages HTML
// de liste qui portent une chaîne de requête (leur rendu lit l'API en interne, donc hors de la première). Compteurs séparés.
// Lecture publique : si Redis est indisponible, la requête passe (fail-open, journalisé par le limiteur) ; la limite protège de l'abus, pas de la fraude.
import { EXPLORER_LIMITE_PAGES_PAR_MINUTE, EXPLORER_LIMITE_PAR_MINUTE } from '../../../shared/explorer'
import { enforceLimit } from '../limiteur'

const FENETRE_SECONDES = 60
const CLE = 'explorer'
const CLE_PAGES = 'explorer-pages'

/**
 * `ip` = null pour un appel INTERNE de Nitro (rendu serveur d'une page d'Explorer : `$fetch` local, sans socket) : jamais limité. Sinon tous
 * les rendus partageraient une même clé et le robot de Google suffirait à bloquer le site. Une requête externe a toujours une adresse de socket
 * réelle (nginx joint Nitro en TCP sur 127.0.0.1) : aucun en-tête (X-Forwarded-For) ne peut la rendre « interne ».
 */
export async function limiterExplorer(ip: string | null): Promise<void> {
  if (ip === null) return
  await enforceLimit(`${CLE}:${ip}`, EXPLORER_LIMITE_PAR_MINUTE, FENETRE_SECONDES)
}

/** Pages HTML de liste avec une chaîne de requête (voir `estPageExplorerALimiter`). `ip` = null : appel interne, jamais limité. */
export async function limiterPagesExplorer(ip: string | null): Promise<void> {
  if (ip === null) return
  await enforceLimit(`${CLE_PAGES}:${ip}`, EXPLORER_LIMITE_PAGES_PAR_MINUTE, FENETRE_SECONDES)
}
