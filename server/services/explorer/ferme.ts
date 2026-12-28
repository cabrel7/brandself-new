// Explorer v1 : frein d'urgence `EXPLORER_PUBLIC` (shared/env.ts, ouvert par défaut). Fermé, `/explorer/**` et `/api/explorer/**` répondent
// le même 404 (middleware `explorer-ferme.ts`) et le sitemap d'Explorer est vide ; rien d'autre ne change. Jamais de `process.env` ici.
import { env } from '../../../shared/env'
import { estSousChemin, normaliserChemin } from '../../mcp/chemin'

const PREFIXE_PAGES = '/explorer'
const PREFIXE_API = '/api/explorer'

export function explorerPublic(): boolean {
  return env.EXPLORER_PUBLIC
}

/** Chemin d'une page ou d'une route d'Explorer. Normalisé avant comparaison (`//`, `%65`, casse, `./`, query) comme le garde du MCP. */
export function estCheminExplorer(cheminBrut: string): boolean {
  const chemin = normaliserChemin(cheminBrut)
  return estSousChemin(chemin, PREFIXE_PAGES) || estSousChemin(chemin, PREFIXE_API)
}

/** Chemin d'une PAGE d'Explorer, jamais de son API JSON (le SEO ne concerne que les pages). Même normalisation que `estCheminExplorer`. */
export function estPageExplorer(cheminBrut: string): boolean {
  return estSousChemin(normaliserChemin(cheminBrut), PREFIXE_PAGES)
}
