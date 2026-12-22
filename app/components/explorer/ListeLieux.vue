<script setup lang="ts">
import type { EntreeListeExplorer } from '~/utils/explorer-liste'

// Pays et villes où des professionnels sont présents : même présentation que les catégories, icône de lieu en plus.
defineProps<{ entrees: readonly EntreeListeExplorer[] }>()
</script>

<template>
  <ul class="m-0 grid list-none grid-cols-1 gap-x-6 p-0 md:grid-cols-2 min-[1280px]:grid-cols-3">
    <li v-for="entree in entrees" :key="entree.href" class="m-0 border-b border-bordure">
      <NuxtLink :to="entree.href" class="flex min-h-(--cible-tactile) items-center justify-between gap-3 py-2 text-encre no-underline hover:text-accent-texte">
        <span class="flex items-center gap-2 font-medium">
          <UIcon name="i-ph-map-pin" class="size-5 shrink-0 text-accent" aria-hidden="true" />
          {{ entree.libelle }}
        </span>
        <span v-if="entree.nombre !== undefined" class="text-(length:--fs-14) text-texte-secondaire">{{ entree.nombre }}</span>
      </NuxtLink>
    </li>
  </ul>
</template>
