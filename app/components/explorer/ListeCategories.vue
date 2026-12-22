<script setup lang="ts">
import type { EntreeListeExplorer } from '~/utils/explorer-liste'

// Domaines, catégories ou villes : un libellé et, quand on le connaît, le nombre de vitrines. Toute la ligne est un lien.
defineProps<{ entrees: readonly EntreeListeExplorer[] }>()
</script>

<template>
  <ul class="m-0 grid list-none grid-cols-1 gap-x-6 p-0 md:grid-cols-2 min-[1280px]:grid-cols-3">
    <li v-for="entree in entrees" :key="entree.href" class="m-0 border-b border-bordure">
      <NuxtLink :to="entree.href" class="flex min-h-(--cible-tactile) items-center justify-between gap-3 py-2 text-encre no-underline hover:text-accent-texte">
        <span class="font-medium">{{ entree.libelle }}</span>
        <span v-if="entree.nombre !== undefined" class="text-(length:--fs-14) text-texte-secondaire">{{ entree.nombre }}</span>
      </NuxtLink>
    </li>
  </ul>
</template>
