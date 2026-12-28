<script setup lang="ts">
import type { CarteRealisationExplorerDTO } from '#shared/dto/explorer'
import { realisationDetailHref } from '#shared/realisations'

// Réalisations d'une ville ou d'une catégorie. `mosaique` : une grande image et les autres autour ; `bande` : même hauteur, largeurs inégales, qui
// défile. Chaque image mène à la réalisation, sur la vitrine de son auteur.
const props = defineProps<{ realisations: readonly CarteRealisationExplorerDTO[], forme: 'mosaique' | 'bande', prioritaire?: boolean }>()

const LARGEURS_BANDE = ['w-72 md:w-110', 'w-52 md:w-64', 'w-64 md:w-88'] as const
const MOSAIQUE_MAX = 5
const montrees = computed(() => (props.forme === 'mosaique' ? props.realisations.slice(0, MOSAIQUE_MAX) : props.realisations))

/** Mosaïque sans trou : à trois ou quatre images, les dernières s'élargissent pour finir la grille. */
function placeMosaique(index: number): { carte: string, cadre: string } {
  const nombre = montrees.value.length
  if (index === 0) return { carte: 'col-span-2 lg:row-span-2', cadre: 'aspect-4/3 lg:aspect-auto lg:min-h-0 lg:flex-1 lg:basis-0' }
  if (nombre === 3) return { carte: 'lg:col-span-2', cadre: 'aspect-4/3 lg:aspect-8/3' }
  if (nombre === 4 && index === 3) return { carte: 'col-span-2', cadre: 'aspect-2/1 lg:aspect-8/3' }
  return { carte: '', cadre: 'aspect-4/3' }
}
</script>

<template>
  <ul
    class="m-0 list-none p-0"
    :class="forme === 'bande'
      ? 'flex snap-x gap-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
      : 'grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4'"
  >
    <li
      v-for="(realisation, index) in montrees"
      :key="`${realisation.vitrine.username}-${realisation.slug}`"
      class="group relative m-0 flex flex-col"
      :class="forme === 'bande' ? ['shrink-0 snap-start', LARGEURS_BANDE[index % LARGEURS_BANDE.length]] : placeMosaique(index).carte"
    >
      <div class="overflow-hidden rounded-sm bg-surface" :class="forme === 'bande' ? 'h-60 md:h-80' : placeMosaique(index).cadre">
        <ExplorerImage
          :media="realisation.image"
          :alt="realisation.titre"
          :prioritaire="prioritaire && index === 0"
          :sizes="index === 0 && forme === 'mosaique' ? '(min-width: 1024px) 50vw, 100vw' : '(min-width: 1024px) 28vw, 60vw'"
          class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      </div>
      <p class="m-0 mt-3 leading-snug font-semibold text-encre">
        <NuxtLink :to="realisationDetailHref(realisation.vitrine.username, realisation.slug)" class="text-encre no-underline underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
          {{ realisation.titre }}
        </NuxtLink>
      </p>
      <p class="m-0 mt-1 text-(length:--fs-14) text-texte-secondaire">
        {{ realisation.vitrine.nomAffiche }}, {{ realisation.vitrine.metier }}
      </p>
    </li>
  </ul>
</template>
