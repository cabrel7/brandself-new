<script setup lang="ts">
import type { BesoinExplorerDTO } from '#shared/dto/explorer'
import { ANCRE_BESOINS } from '~/utils/explorer-nav'
import { TUILE_BESOIN, hrefBesoin, urlVisuelBesoin } from '~/utils/explorer-accueil'
import { libelleNombreVitrines } from '~/utils/explorer-seo'

// « Explorer par besoin » : un rail de grandes tuiles photo. Chaque tuile est un lien natif vers le domaine du besoin ; le voile
// de la palette garde le titre lisible quelle que soit la photo.
defineProps<{ besoins: readonly BesoinExplorerDTO[] }>()

const TEXTES = {
  titre: 'Explorer par besoin',
  aide: 'Partez de ce que vous voulez accomplir, pas d’un métier.',
  label: 'Besoins, défilement horizontal',
} as const
</script>

<template>
  <ExplorerRail id="titre-besoins" :ancre="ANCRE_BESOINS" :titre="TEXTES.titre" :aide="TEXTES.aide" :label="TEXTES.label">
    <li v-for="besoin in besoins" :key="besoin.slug" class="m-0 w-60 shrink-0 snap-start md:w-70">
      <NuxtLink
        :to="hrefBesoin(besoin)"
        data-focus="interne"
        class="group relative isolate flex aspect-3/4 flex-col justify-end overflow-hidden rounded-(--rayon-carte) bg-(--nuit) p-5 text-(--sur-nuit) no-underline"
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
        <span class="absolute inset-0 -z-10 bg-linear-to-t from-[color-mix(in_srgb,var(--nuit)_92%,transparent)] via-[color-mix(in_srgb,var(--nuit)_55%,transparent)] to-transparent" aria-hidden="true" />
        <span class="mb-3 inline-grid size-10 place-items-center rounded-(--rayon-interne) bg-accent-doux text-accent-texte" aria-hidden="true">
          <UIcon :name="besoin.icone" class="size-6" />
        </span>
        <span class="font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-medium text-balance">{{ besoin.libelle }}</span>
        <span class="mt-2 flex items-center justify-between text-(length:--fs-14) text-(--sur-nuit-doux)">
          {{ libelleNombreVitrines(besoin.nombre) }}
          <UIcon name="i-ph-arrow-right" class="size-5 text-(--sur-nuit) transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
        </span>
      </NuxtLink>
    </li>
  </ExplorerRail>
</template>
