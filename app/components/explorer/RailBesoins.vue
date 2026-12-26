<script setup lang="ts">
import type { BesoinExplorerDTO } from '#shared/dto/explorer'
import { ANCRE_BESOINS } from '~/utils/explorer-nav'
import { TUILE_BESOIN, hrefBesoin, urlVisuelBesoin } from '~/utils/explorer-accueil'

// « Explorer par besoin » : une bande de photos de même hauteur et de largeurs inégales, qui défile. Chaque photo est un lien natif vers le domaine
// du besoin ; le voile de la palette garde le titre lisible quelle que soit la photo.
defineProps<{ besoins: readonly BesoinExplorerDTO[] }>()

const TEXTES = {
  titre: 'Explorer par besoin',
  aide: 'Partez de ce que vous voulez accomplir, pas d’un métier.',
  label: 'Besoins, défilement horizontal',
} as const

/** Trois largeurs qui alternent : la bande a un rythme, pas une rangée de tuiles pareilles. */
const LARGEURS = ['w-72 md:w-110', 'w-56 md:w-64', 'w-64 md:w-80'] as const
</script>

<template>
  <ExplorerRail id="titre-besoins" :ancre="ANCRE_BESOINS" :titre="TEXTES.titre" :aide="TEXTES.aide" :label="TEXTES.label">
    <li v-for="(besoin, index) in besoins" :key="besoin.slug" class="m-0 shrink-0 snap-start" :class="LARGEURS[index % LARGEURS.length]">
      <NuxtLink
        :to="hrefBesoin(besoin)"
        data-focus="interne"
        class="group relative isolate flex h-80 flex-col justify-end overflow-hidden rounded-sm bg-(--nuit) p-5 text-(--sur-nuit) no-underline md:h-96"
      >
        <img
          :src="urlVisuelBesoin(besoin.visuel)"
          :width="TUILE_BESOIN.largeur"
          :height="TUILE_BESOIN.hauteur"
          alt=""
          loading="lazy"
          decoding="async"
          class="absolute inset-0 -z-10 size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        >
        <span class="absolute inset-0 -z-10 bg-linear-to-t from-[color-mix(in_srgb,var(--nuit)_92%,transparent)] via-[color-mix(in_srgb,var(--nuit)_45%,transparent)] via-45% to-transparent" aria-hidden="true" />
        <span class="font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-medium text-balance decoration-1 underline-offset-4 group-hover:underline md:text-[1.75rem]">{{ besoin.libelle }}</span>
      </NuxtLink>
    </li>
  </ExplorerRail>
</template>
