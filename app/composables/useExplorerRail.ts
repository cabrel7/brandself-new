// Rail horizontal d'Explorer (besoins, services, professionnels d'une catégorie) : le rail se parcourt déjà au doigt, à la molette
// et au clavier (zone focusable) sans JavaScript ; les flèches « Précédent / Suivant » ne sont montrées qu'une fois la page active.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Ref } from 'vue'

/** Part de la largeur visible parcourue à chaque clic : la dernière tuile vue reste visible, on ne perd pas le fil. */
const PART_PAGE = 0.85
/** Marge (px) sous laquelle on considère être au bord du rail. */
const MARGE_BORD_PX = 4

export function useExplorerRail(rail: Ref<HTMLElement | null>) {
  const actif = ref(false)
  const peutReculer = ref(false)
  const peutAvancer = ref(false)
  let observeur: ResizeObserver | null = null

  function mettreAJour(): void {
    const element = rail.value
    if (!element) return
    peutReculer.value = element.scrollLeft > MARGE_BORD_PX
    peutAvancer.value = element.scrollLeft + element.clientWidth < element.scrollWidth - MARGE_BORD_PX
  }

  function aller(sens: -1 | 1): void {
    const element = rail.value
    if (!element) return
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollBy({ left: sens * element.clientWidth * PART_PAGE, behavior: reduit ? 'auto' : 'smooth' })
  }

  onMounted(() => {
    actif.value = true
    const element = rail.value
    if (!element) return
    element.addEventListener('scroll', mettreAJour, { passive: true })
    observeur = new ResizeObserver(mettreAJour)
    observeur.observe(element)
    mettreAJour()
  })

  onBeforeUnmount(() => {
    rail.value?.removeEventListener('scroll', mettreAJour)
    observeur?.disconnect()
  })

  return { actif, peutReculer, peutAvancer, aller }
}
