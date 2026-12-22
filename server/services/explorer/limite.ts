// Explorer v1 : limite de requêtes publiques, par minute et par adresse IP, partagée par toutes les routes `/api/explorer/**`.
// Lecture publique : si Redis est indisponible, la requête passe (fail-open, journalisé par le limiteur) ; la limite protège de l'abus, pas de la fraude.
import { EXPLORER_LIMITE_PAR_MINUTE } from '../../../shared/explorer'
import { TooManyRequestsError } from '../../exceptions/http'
import { hitLimit } from '../limiteur'

const FENETRE_SECONDES = 60
const CLE = 'explorer'

/**
 * `ip` = null pour un appel INTERNE de Nitro (rendu serveur d'une page d'Explorer : `$fetch` local, sans socket) : jamais limité. Sinon tous
 * les rendus partageraient une même clé et le robot de Google suffirait à bloquer le site. Une requête externe a toujours une adresse de socket
 * réelle (nginx joint Nitro en TCP sur 127.0.0.1) : aucun en-tête (X-Forwarded-For) ne peut la rendre « interne ».
 */
export async function limiterExplorer(ip: string | null): Promise<void> {
  if (ip === null) return
  const etat = await hitLimit(`${CLE}:${ip}`, EXPLORER_LIMITE_PAR_MINUTE, FENETRE_SECONDES)
  if (!etat.allowed) throw new TooManyRequestsError(etat.retryAfter)
}
