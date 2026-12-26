<script setup lang="ts">
import type { EntreeListeExplorer } from '~/utils/explorer-liste'

// Domaines, métiers ou villes en liens typographiques, à la suite. Le nombre de vitrines n'apparaît que s'il y en a (jamais « 0 »).
withDefaults(defineProps<{ entrees: readonly EntreeListeExplorer[], petite?: boolean }>(), { petite: false })
</script>

<template>
  <ul class="m-0 flex list-none flex-wrap p-0" :class="petite ? 'gap-x-5' : 'gap-x-8 gap-y-1'">
    <li v-for="entree in entrees" :key="entree.href" class="m-0">
      <NuxtLink
        :to="entree.href"
        class="group inline-flex min-h-(--cible-tactile) min-w-(--cible-tactile) items-baseline gap-2 py-2 text-encre no-underline"
      >
        <span class="decoration-1 underline-offset-4 group-hover:underline" :class="petite ? '' : 'font-(family-name:--font-titre) text-[clamp(1.25rem,2.4vw,1.75rem)] leading-tight font-medium'">{{ entree.libelle }}</span>
        <span v-if="entree.nombre" class="text-(length:--fs-14) text-texte-secondaire">{{ entree.nombre }}<span class="sr-only"> {{ entree.nombre > 1 ? 'vitrines' : 'vitrine' }}</span></span>
      </NuxtLink>
    </li>
  </ul>
</template>
