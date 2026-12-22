// Défilement infini d'Explorer, pour TOUTES les listes : la première page vient du rendu serveur, les suivantes se chargent
// quand la sentinelle (posée sous la liste) approche de l'écran. Jamais de bouton ni de numéros de page : sans JavaScript, un
// lien `rel="next"` (ExplorerDefilement) donne accès à la page suivante.
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import type { Ref } from 'vue'

export interface PageDefilement<T> {
  items: T[]
  page: number
  pages: number
  total: number
}

/** Ce que ExplorerDefilement lit de l'état d'un défilement (indépendant du type des lignes). */
export interface EtatDefilement {
  items: readonly unknown[]
  /** Lignes vues jusqu'ici, pages précédentes comprises (`?page=3` part de 2 pages) : le compteur « 12 sur 60 ». */
  affiches: number
  total: number
  enCours: boolean
  erreur: boolean
  termine: boolean
  poserSentinelle: (element: unknown) => void
  reessayer: () => void
}

/** Distance (px) à laquelle la sentinelle déclenche le chargement : la suite arrive avant que l'on atteigne le bas. */
const MARGE_DECLENCHEMENT_PX = 400

export function useDefilementInfini<T>(options: {
  initial: PageDefilement<T>
  /** Clé stable d'une ligne : une ligne déjà vue est ignorée (un ajout de vitrine décale les pages). */
  cle: (item: T) => string
  charger: (page: number, signal: AbortSignal) => Promise<PageDefilement<T>>
}) {
  const items = ref([...options.initial.items]) as Ref<T[]>
  const page = ref(options.initial.page)
  const pages = ref(options.initial.pages)
  const total = ref(options.initial.total)
  const vues = new Set(options.initial.items.map(options.cle))
  // Lignes des pages qui précèdent la page rendue par le serveur (arrivée par un lien `?page=N`).
  const decalage = options.initial.page <= 1
    ? 0
    : options.initial.page >= options.initial.pages
      ? Math.max(0, options.initial.total - options.initial.items.length)
      : (options.initial.page - 1) * options.initial.items.length
  const affiches = computed(() => decalage + items.value.length)
  let abandon: AbortController | null = null
  const enCours = ref(false)
  const erreur = ref(false)
  let observer: IntersectionObserver | null = null
  let sentinelle: Element | null = null

  const termine = computed(() => page.value >= pages.value)

  async function suivante(): Promise<void> {
    if (enCours.value || erreur.value || termine.value) return
    enCours.value = true
    abandon = new AbortController()
    try {
      const suite = await options.charger(page.value + 1, abandon.signal)
      const nouvelles = suite.items.filter((item) => {
        const cle = options.cle(item)
        if (vues.has(cle)) return false
        vues.add(cle)
        return true
      })
      items.value.push(...nouvelles)
      page.value = suite.page
      pages.value = suite.pages
      total.value = suite.total
    } catch {
      // Navigation ou démontage : la requête est annulée, ce n'est pas une erreur à montrer.
      if (!abandon?.signal.aborted) erreur.value = true
    } finally {
      enCours.value = false
      // La sentinelle peut rester visible (page courte) : on la ré-observe pour relancer le calcul.
      if (observer && sentinelle) {
        observer.unobserve(sentinelle)
        observer.observe(sentinelle)
      }
    }
  }

  function reessayer(): void {
    erreur.value = false
    void suivante()
  }

  function creerObserver(): void {
    if (observer || !('IntersectionObserver' in window)) return
    observer = new IntersectionObserver((entrees) => {
      if (entrees.some((entree) => entree.isIntersecting)) void suivante()
    }, { rootMargin: `0px 0px ${MARGE_DECLENCHEMENT_PX}px 0px` })
    if (sentinelle) observer.observe(sentinelle)
  }

  /** Référence de fonction du gabarit : `:ref="etat.poserSentinelle"`. */
  function poserSentinelle(element: unknown): void {
    if (sentinelle && observer) observer.unobserve(sentinelle)
    sentinelle = element instanceof Element ? element : null
    if (sentinelle && observer) observer.observe(sentinelle)
  }

  onMounted(creerObserver)
  onBeforeUnmount(() => {
    abandon?.abort()
    observer?.disconnect()
    observer = null
  })

  return reactive({
    items,
    affiches,
    page,
    pages,
    total,
    enCours,
    erreur,
    termine,
    poserSentinelle,
    reessayer,
  })
}
