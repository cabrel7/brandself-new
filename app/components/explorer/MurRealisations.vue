<script setup lang="ts">
import type { CarteRealisationExplorerDTO } from '#shared/dto/explorer'
import { initialesDe } from '~/utils/explorer-carte'

// « Le travail d'abord » : un mur de réalisations en colonnes inégales (colonnes CSS : chaque image garde son format, aucun
// recadrage ni JavaScript). Légende puis auteur sous chaque image ; l'image et le titre mènent à la vitrine de son auteur.
defineProps<{ realisations: readonly CarteRealisationExplorerDTO[] }>()

const hrefVitrine = (username: string): string => `/${username}`
</script>

<template>
  <ul class="m-0 list-none columns-2 gap-x-3 p-0 md:columns-3 md:gap-x-5 lg:columns-4">
    <li v-for="realisation in realisations" :key="`${realisation.vitrine.username}-${realisation.slug}`" class="group relative m-0 mb-6 break-inside-avoid">
      <div class="overflow-hidden rounded-(--rayon-interne) bg-accent-doux">
        <ExplorerImage
          :media="realisation.image"
          :alt="realisation.titre"
          sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
          class="h-auto w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      </div>
      <p class="m-0 mt-3 font-semibold text-encre">
        <NuxtLink :to="hrefVitrine(realisation.vitrine.username)" class="text-encre no-underline after:absolute after:inset-0 after:content-['']">
          {{ realisation.titre }}
        </NuxtLink>
      </p>
      <p class="m-0 mt-1 flex items-center gap-2 text-(length:--fs-14) text-texte-secondaire">
        <span class="inline-grid size-6 shrink-0 place-items-center rounded-full bg-accent-doux text-(length:--fs-12) font-bold text-accent-texte" aria-hidden="true">{{ initialesDe(realisation.vitrine.nomAffiche) }}</span>
        <span class="min-w-0">{{ realisation.vitrine.nomAffiche }}</span>
      </p>
    </li>
  </ul>
</template>
