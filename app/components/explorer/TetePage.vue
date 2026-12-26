<script setup lang="ts">
import type { ElementFilExplorer } from '~/utils/explorer-seo'

// Tête éditoriale des pages d'Explorer : fil d'Ariane, très grand titre (le seul h1, uniforme), une phrase, puis ce que la page ajoute (slot).
// Le fil visible est celui du JSON-LD (construit une fois par la page). `geant` : nom de lieu, sur toute la largeur.
withDefaults(defineProps<{
  titre: string
  chapo?: string | null
  fil?: readonly ElementFilExplorer[] | null
  geant?: boolean
  serree?: boolean
}>(), { chapo: null, fil: null, geant: false, serree: false })
</script>

<template>
  <header class="flex flex-col gap-5 pt-2 md:gap-6" :class="serree ? 'pb-6 md:pb-8' : 'pb-10 md:pb-14'">
    <ExplorerFilAriane v-if="fil" :elements="fil" />
    <h1
      class="m-0 text-balance font-(family-name:--font-titre) leading-[1.06] font-medium tracking-[-0.035em] wrap-break-word text-encre"
      :class="geant ? 'text-[clamp(3.25rem,14vw,10rem)]' : 'text-[clamp(2.5rem,7vw,5rem)]'"
    >
      {{ titre }}
    </h1>
    <p v-if="chapo" class="m-0 max-w-[23em] font-(family-name:--font-titre) text-[clamp(1.25rem,2.2vw,1.5rem)] leading-snug text-encre">
      {{ chapo }}
    </p>
    <slot />
  </header>
</template>
