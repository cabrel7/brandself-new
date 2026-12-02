import type { Ref } from 'vue'

/** Position du trait d'entrée active, en pixels, relative à son conteneur. */
export interface IndicateurNavActif {
  x: number
  largeur: number
  visible: boolean
}

const SELECTEUR_ENTREE_ACTIVE = '[aria-current="page"]'

/**
 * Mesure l'entrée active (`aria-current="page"`) d'une navigation et suit ses changements de route, de taille
 * et de police. Le trait ne s'anime que par `transform` : x et largeur sont des mesures, pas des propriétés animées.
 */
export function useIndicateurNavActif(conteneur: Ref<HTMLElement | null>): Ref<IndicateurNavActif> {
  const route = useRoute()
  const indicateur = ref<IndicateurNavActif>({ x: 0, largeur: 0, visible: false })

  function mesurer(): void {
    const racine = conteneur.value
    const entree = racine?.querySelector<HTMLElement>(SELECTEUR_ENTREE_ACTIVE)
    if (!racine || !entree) {
      indicateur.value = { ...indicateur.value, visible: false }
      return
    }
    const boiteRacine = racine.getBoundingClientRect()
    const boiteEntree = entree.getBoundingClientRect()
    indicateur.value = { x: boiteEntree.left - boiteRacine.left, largeur: boiteEntree.width, visible: true }
  }

  // Le menu met à jour `aria-current` après le changement de route : on mesure au tick suivant.
  watch(() => route.path, () => nextTick(mesurer))
  onMounted(() => {
    mesurer()
    // Les polices (Figtree) peuvent changer la largeur des entrées après le premier rendu.
    document.fonts?.ready.then(mesurer)
  })
  useResizeObserver(conteneur, mesurer)

  return indicateur
}
