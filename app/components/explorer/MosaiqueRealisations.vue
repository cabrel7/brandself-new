<script setup lang="ts">
import type { CarteRealisationExplorerDTO } from '#shared/dto/explorer'

// Mosaïque de réalisations : le travail d'abord. Chaque image mène à la vitrine de son auteur (lien natif, étiré sur la tuile).
defineProps<{ realisations: readonly CarteRealisationExplorerDTO[] }>()

const hrefVitrine = (username: string): string => `/${username}`
const auteur = (r: CarteRealisationExplorerDTO): string => [r.vitrine.nomAffiche, r.vitrine.metier].filter(Boolean).join(', ')
</script>

<template>
  <ul class="m-0 grid list-none auto-rows-[9rem] grid-cols-2 gap-3 p-0 md:auto-rows-[11rem] md:grid-cols-4">
    <li
      v-for="(realisation, index) in realisations"
      :key="`${realisation.vitrine.username}-${realisation.slug}`"
      class="group relative m-0 overflow-hidden rounded-(--rayon-carte) bg-surface"
      :class="index === 0 ? 'col-span-2 row-span-2' : index === 3 ? 'md:col-span-2' : ''"
    >
      <img
        :src="realisation.image.url"
        :srcset="realisation.image.srcset || undefined"
        :sizes="index === 0 ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 768px) 25vw, 50vw'"
        :width="realisation.image.largeur"
        :height="realisation.image.hauteur"
        alt=""
        loading="lazy"
        decoding="async"
        class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      >
      <div class="absolute inset-x-0 bottom-0 bg-linear-to-t from-[color-mix(in_srgb,var(--nuit)_85%,transparent)] to-transparent p-4 pt-12 text-(--sur-nuit)">
        <p class="m-0 font-semibold">
          <a :href="hrefVitrine(realisation.vitrine.username)" class="text-(--sur-nuit) no-underline after:absolute after:inset-0 after:content-['']">{{ realisation.titre }}</a>
        </p>
        <p class="m-0 text-(length:--fs-12) text-(--sur-nuit-doux)">
          {{ auteur(realisation) }}
        </p>
      </div>
    </li>
  </ul>
</template>
