<script setup lang="ts">
import type { EntreeListeExplorer } from '~/utils/explorer-liste'

// Domaines, catégories ou villes : une pastille par entrée (libellé et, quand on le connaît, nombre de vitrines).
defineProps<{ entrees: readonly EntreeListeExplorer[] }>()
</script>

<template>
  <ul class="m-0 flex list-none flex-wrap gap-2 p-0">
    <li v-for="entree in entrees" :key="entree.href" class="m-0">
      <NuxtLink
        :to="entree.href"
        class="inline-flex min-h-(--cible-tactile) items-center gap-2 rounded-full border border-bordure bg-champ px-4 font-medium text-encre no-underline transition-colors hover:border-accent hover:bg-accent-doux"
      >
        {{ entree.libelle }}
        <span v-if="entree.nombre !== undefined" class="rounded-full bg-surface px-2 text-(length:--fs-12) font-semibold text-texte-secondaire">{{ entree.nombre }}</span>
      </NuxtLink>
    </li>
  </ul>
</template>
