// Explorer : lire TOUTES les pages d'une liste paginée de l'API et garder le résultat un court instant. Sert aux filtres que l'API ne connaît pas
// encore (services par domaine ou par lieu) et aux réalisations d'une ville ou d'une catégorie. Données publiques seulement : le résultat est partagé
// entre visiteurs côté serveur, il ne doit jamais dépendre d'une session.

export interface PageARassembler<T> {
  items: readonly T[]
  pages: number
}

interface Entree {
  expire: number
  promesse: Promise<unknown>
}

const memoire = new Map<string, Entree>()

/** Réponse de `lire`, partagée par les appels de même clé pendant `dureeMs`. Un échec n'est jamais gardé. */
export function partager<T>(cle: string, dureeMs: number, lire: () => Promise<T>, maintenant: number = Date.now()): Promise<T> {
  const connue = memoire.get(cle)
  if (connue && connue.expire > maintenant) return connue.promesse as Promise<T>
  const promesse = lire()
  const entree: Entree = { expire: maintenant + dureeMs, promesse }
  memoire.set(cle, entree)
  promesse.catch(() => {
    if (memoire.get(cle) === entree) memoire.delete(cle)
  })
  return promesse
}

/** Toutes les lignes, dans l'ordre des pages : la première page dit combien il y en a, les autres se lisent ensemble. */
export async function rassemblerPages<T>(lirePage: (page: number) => Promise<PageARassembler<T>>): Promise<T[]> {
  const premiere = await lirePage(1)
  const suite = await Promise.all(Array.from({ length: Math.max(0, premiere.pages - 1) }, (_, i) => lirePage(i + 2)))
  return [premiere, ...suite].flatMap((page) => [...page.items])
}
