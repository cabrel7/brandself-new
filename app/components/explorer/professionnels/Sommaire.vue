<script setup lang="ts">
import type { EntreeSommaire } from '~/utils/explorer-professionnels'

// Sommaire des domaines, toujours sous la main : une colonne à gauche sur grand écran, une bande qui défile sous la barre du haut sinon. Un domaine déjà
// dans la page s'atteint par son ancre ; un domaine pas encore chargé mène à sa propre liste. Le domaine en cours de lecture est signalé.
const props = defineProps<{ entrees: readonly EntreeSommaire[] }>()

const TEXTE_LABEL = 'Aller à un domaine'
/** Ligne de lecture : sous la barre du haut et la bande du sommaire. */
const MARGE_LECTURE = '-20% 0px -70% 0px'
/** Tout ce qui est sous cette ligne, aussi bas soit-il : le premier domaine y est quand on est remonté au-dessus de la liste. */
const MARGE_AVANT_LISTE = '-30% 0px 1000000px 0px'

const nav = ref<HTMLElement | null>(null)
const enCours = ref<string | null>(null)
let observateur: IntersectionObserver | null = null
let observateurDebut: IntersectionObserver | null = null

function arreter(): void {
  observateur?.disconnect()
  observateurDebut?.disconnect()
}

function observer(): void {
  arreter()
  if (!('IntersectionObserver' in window)) return
  const observes: Element[] = []
  const surLaLigne = new Set<Element>()
  observateur = new IntersectionObserver((changements) => {
    for (const { target, isIntersecting } of changements) {
      if (isIntersecting) surLaLigne.add(target)
      else surLaLigne.delete(target)
    }
    const lu = observes.find((groupe) => surLaLigne.has(groupe))
    // Entre deux domaines, ou sous la liste, on garde le dernier lu.
    if (lu) enCours.value = `#${lu.getAttribute('aria-labelledby') ?? ''}`
  }, { rootMargin: MARGE_LECTURE })
  // Remonté au-dessus du premier domaine, même d'un bond : plus aucun n'est en cours.
  observateurDebut = new IntersectionObserver((changements) => {
    if (changements.at(-1)?.intersectionRatio === 1) enCours.value = null
  }, { rootMargin: MARGE_AVANT_LISTE, threshold: 1 })
  for (const { href, dansLaPage } of props.entrees) {
    const groupe = dansLaPage ? document.getElementById(href.slice(1))?.closest('section') : null
    if (groupe) observes.push(groupe)
  }
  for (const groupe of observes) observateur.observe(groupe)
  const premierTitre = observes[0]?.querySelector('h2')
  if (premierTitre) observateurDebut.observe(premierTitre)
}

/** La bande suit la lecture : l'entrée en cours reste visible (défilement horizontal seulement). */
watch(enCours, async () => {
  await nextTick()
  const bande = nav.value?.querySelector('ul')
  const entree = nav.value?.querySelector<HTMLElement>('[aria-current="true"]')
  if (!bande || bande.scrollWidth <= bande.clientWidth) return
  bande.scrollTo({ left: entree ? entree.offsetLeft - bande.clientWidth / 3 : 0 })
})
watch(() => props.entrees, () => nextTick(observer))
onMounted(observer)
onBeforeUnmount(arreter)

/** Sans changer l'adresse : la page est recréée à chaque adresse, la suite déjà chargée serait perdue. */
function aller(evenement: MouseEvent, href: string): void {
  const titre = document.getElementById(href.slice(1))
  if (!titre || evenement.metaKey || evenement.ctrlKey || evenement.shiftKey) return
  evenement.preventDefault()
  titre.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  titre.focus({ preventScroll: true })
}

const classeEntree = (href: string): string[] => [
  'inline-flex min-h-(--cible-tactile) items-center gap-2 whitespace-nowrap no-underline transition-colors hover:text-encre max-lg:border-b-2 lg:w-full lg:justify-between lg:border-l-2 lg:pl-4 lg:whitespace-normal lg:leading-tight',
  enCours.value === href ? 'border-accent font-semibold text-encre' : 'border-transparent font-medium text-texte-secondaire',
]
</script>

<template>
  <nav ref="nav" :aria-label="TEXTE_LABEL" class="z-30 max-lg:sticky max-lg:top-16 max-lg:-mx-4 max-lg:border-y max-lg:border-bordure max-lg:bg-fond md:max-lg:-mx-6 lg:sticky lg:top-24 lg:self-start">
    <ul class="relative m-0 flex list-none gap-5 overflow-x-auto p-0 [scrollbar-width:none] max-lg:px-4 md:max-lg:px-6 lg:max-h-[calc(100vh-8rem)] lg:flex-col lg:gap-0 lg:overflow-y-auto [&::-webkit-scrollbar]:hidden">
      <li v-for="entree in entrees" :key="entree.libelle" class="m-0 shrink-0">
        <a v-if="entree.dansLaPage" :href="entree.href" data-focus="interne" :aria-current="enCours === entree.href ? 'true' : undefined" :class="classeEntree(entree.href)" @click="aller($event, entree.href)">
          {{ entree.libelle }} <span v-if="entree.nombre" class="text-(length:--fs-14) font-normal">{{ entree.nombre }}</span>
        </a>
        <!-- Même page, autre filtre : sans cela, le routeur annoncerait chaque lien comme la page courante. -->
        <NuxtLink v-else :to="entree.href" aria-current-value="false" data-focus="interne" :class="classeEntree(entree.href)">
          {{ entree.libelle }} <span v-if="entree.nombre" class="text-(length:--fs-14) font-normal">{{ entree.nombre }}</span>
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>
