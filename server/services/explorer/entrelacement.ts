// Rangées de l'accueil : au plus `parVitrine` éléments d'une même vitrine, répartis en tour de rôle entre les vitrines.
// Fonction pure (aucun accès base) : l'ordre « récents d'abord » à l'intérieur d'une vitrine est celui de l'entrée.

/** Combien de lignes lire pour que le tour de rôle ait du choix : plusieurs fois la limite finale, en une seule requête. */
export const ENTRELACEMENT_SURCHARGE = 4

interface AvecVitrine { vitrine: { username: string } }

/**
 * Prend au plus `parVitrine` éléments par vitrine, puis les sert un par vitrine à chaque tour (les vitrines sont ordonnées par leur
 * élément le plus récent), jusqu'à `total`. Deux éléments d'une même vitrine ne se suivent que si aucune autre vitrine n'a plus rien à donner.
 */
export function entrelacerParVitrine<T extends AvecVitrine>(elements: readonly T[], parVitrine: number, total: number): T[] {
  const groupes = new Map<string, T[]>()
  for (const element of elements) {
    const groupe = groupes.get(element.vitrine.username)
    if (groupe === undefined) groupes.set(element.vitrine.username, [element])
    else if (groupe.length < parVitrine) groupe.push(element)
  }
  const files = [...groupes.values()]
  const sortie: T[] = []
  for (let rang = 0; rang < parVitrine && sortie.length < total; rang++) {
    for (const file of files) {
      const element = file[rang]
      if (element === undefined) continue
      sortie.push(element)
      if (sortie.length >= total) break
    }
  }
  return sortie
}

/**
 * Une rangée de l'accueil : d'abord les vitrines qui ne sont pas dans `dejaMontrees` (rangées du dessus) ; les autres ne complètent que s'il reste de la place. Mêmes
 * règles qu'`entrelacerParVitrine` (plafond par vitrine, tour de rôle) sur l'ensemble retenu.
 */
export function composerRangee<T extends AvecVitrine>(elements: readonly T[], dejaMontrees: ReadonlySet<string>, parVitrine: number, total: number): T[] {
  const deja = (element: T): boolean => dejaMontrees.has(element.vitrine.username)
  const inedits = entrelacerParVitrine(elements.filter((e) => !deja(e)), parVitrine, total)
  const complement = entrelacerParVitrine(elements.filter(deja), parVitrine, total - inedits.length)
  return entrelacerParVitrine([...inedits, ...complement], parVitrine, total)
}
