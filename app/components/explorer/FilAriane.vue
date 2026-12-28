<script setup lang="ts">
import type { ElementFilExplorer } from '~/utils/explorer-seo'

// Fil d'Ariane visible : mêmes éléments que le JSON-LD (construits une seule fois par la page). Sur téléphone, seulement le retour vers le parent, sur une
// ligne : le titre de la page, juste dessous, dit déjà où l'on est.
const props = defineProps<{ elements: readonly ElementFilExplorer[] }>()

const TEXTE_NAVIGATION = 'Fil d’Ariane'
const parent = computed(() => props.elements.findLastIndex((element) => !element.courant))
</script>

<template>
  <nav :aria-label="TEXTE_NAVIGATION">
    <ol class="m-0 flex list-none flex-wrap items-center gap-x-2 p-0 text-(length:--fs-14) text-texte-secondaire">
      <li v-for="(element, index) in elements" :key="element.chemin" class="flex items-center gap-2 whitespace-nowrap" :class="index === parent ? '' : 'max-md:hidden'">
        <UIcon v-if="index > 0" name="i-ph-caret-right" class="size-4 max-md:hidden" aria-hidden="true" />
        <span v-if="element.courant" aria-current="page" class="font-semibold text-encre">{{ element.libelle }}</span>
        <NuxtLink v-else :to="element.chemin" class="inline-flex min-h-(--cible-tactile) min-w-(--cible-tactile) items-center gap-1.5 text-accent-texte">
          <UIcon v-if="index === parent" name="i-ph-caret-left" class="size-4 md:hidden" aria-hidden="true" />
          {{ element.libelle }}
        </NuxtLink>
      </li>
    </ol>
  </nav>
</template>
