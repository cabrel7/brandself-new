import { defineEventHandler } from 'h3'
import { CONTEXTE_EXPLORER_DEMO } from '../../shared/demo'
import { explorerContientDemo } from '../services/explorer/demo'
import { estPageExplorer } from '../services/explorer/ferme'

// Vitrines de démonstration en ligne : tant qu'il en existe une, chaque PAGE d'Explorer est rendue en `noindex, nofollow` (voir
// services/explorer/demo.ts). Ce middleware ne pose PAS d'en-tête : le module robots l'écrase (constaté en production). Il marque la requête
// (`event.context`) ; `useSeoExplorer` lit ce marqueur au rendu et pose la directive dans la page (balise ET en-tête), comme pour les
// vitrines `demo-…`. Hors des pages d'Explorer (API JSON, vitrines, reste du site), rien ne change.
export default defineEventHandler(async (event) => {
  if (!estPageExplorer(event.path)) return
  if (await explorerContientDemo()) event.context[CONTEXTE_EXPLORER_DEMO] = true
})
