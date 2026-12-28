// Explorer : garder une réponse de l'API un court instant. L'accueil (lieux, domaines) sert à toutes les pages : il n'est lu qu'une fois. Données publiques
// seulement : le résultat est partagé entre visiteurs côté serveur, il ne doit jamais dépendre d'une session.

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
