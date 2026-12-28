import { defineEventHandler, setResponseHeader } from 'h3'
import { NOINDEX_DEMO } from '../../shared/seo'
import { explorerContientDemo } from '../services/explorer/demo'
import { estPageExplorer } from '../services/explorer/ferme'

// Vitrines de démonstration en ligne : tant qu'il en existe une, toutes les PAGES d'Explorer répondent `X-Robots-Tag: noindex, nofollow`
// (voir services/explorer/demo.ts). Un seul endroit pour ces pages (accueil, domaines, villes, listes) au lieu d'une règle par page :
// elles décident déjà de leur propre indexation d'après le nombre de vitrines, que la démonstration fausserait.
// Hors de ces pages (API JSON, vitrines, reste du site), rien ne change.
export default defineEventHandler(async (event) => {
  if (!estPageExplorer(event.path)) return
  if (await explorerContientDemo()) setResponseHeader(event, 'X-Robots-Tag', NOINDEX_DEMO)
})
