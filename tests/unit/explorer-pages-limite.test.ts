// Explorer : quelles pages HTML sont limitées. Les quatre pages de liste AVEC une chaîne de requête (elles lancent le SQL à chaque appel) ; jamais une page sans
// paramètre (la seule que les robots parcourent), ni l'API, qui a sa propre limite.
import { describe, expect, it } from 'vitest'
import { estPageExplorerALimiter } from '../../server/utils/explorer-entrees'

const PAGES = ['recherche', 'services', 'professionnels', 'realisations']

describe('estPageExplorerALimiter', () => {
  it.each(PAGES)('/explorer/%s : limitée avec une chaîne de requête, quelle que soit l’écriture du chemin', (page) => {
    for (const chemin of [
      `/explorer/${page}?q=a`, `/explorer/${page}/?q=a`, `/Explorer/${page.toUpperCase()}?q=a`, `//explorer//${page}?q=a`, `/explorer/./${page}?q=a`, `/%65xplorer/${page}?q=a`,
      `/explorer/${page}?x`, `/explorer/${page}/_payload.json?q=a`,
    ]) {
      expect(estPageExplorerALimiter('GET', chemin), chemin).toBe(true)
      expect(estPageExplorerALimiter('HEAD', chemin), chemin).toBe(true)
    }
  })

  it.each(PAGES)('/explorer/%s : jamais limitée sans paramètre', (page) => {
    for (const chemin of [`/explorer/${page}`, `/explorer/${page}/`, `/explorer/${page}?`]) expect(estPageExplorerALimiter('GET', chemin), chemin).toBe(false)
  })

  it('aucune autre adresse ni méthode', () => {
    for (const chemin of [
      '/explorer?x=1', '/explorer/categories?x=1', '/explorer/categories/sante?page=2', '/explorer/recherches?q=a', '/explorer/recherche/autre?q=a', '/api/explorer/recherche?q=a',
      '/dr-cabrel?explorer/recherche', '/?q=/explorer/recherche', '/explorer/%E0%A4%A?q=a',
    ]) expect(estPageExplorerALimiter('GET', chemin), chemin).toBe(false)
    expect(estPageExplorerALimiter('POST', '/explorer/recherche?q=a')).toBe(false)
  })
})
