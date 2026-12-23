<script setup lang="ts">
import type { ElementFilExplorer } from '~/utils/explorer-seo'

// Tête éditoriale des pages d'Explorer : fil d'Ariane, très grand titre (le seul h1, uniforme), chapô en Fraunces à gauche,
// note à droite. Le fil visible est celui du JSON-LD (construit une fois par la page). Slot `visuel` : une image à droite du
// titre sur grand écran (catégories, lieux).
defineProps<{
  titre: string
  chapo?: string | null
  note?: string | null
  fil?: readonly ElementFilExplorer[] | null
}>()
</script>

<template>
  <header class="grid gap-8 pt-2 pb-10 md:pb-14" :class="{ 'lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center lg:gap-14': $slots.visuel }">
    <div class="flex flex-col gap-6">
      <ExplorerFilAriane v-if="fil" :elements="fil" />
      <h1 class="m-0 text-balance font-(family-name:--font-titre) text-[clamp(2.5rem,8.5vw,5.5rem)] leading-[0.98] font-medium tracking-[-0.035em] text-encre">
        {{ titre }}
      </h1>
      <div v-if="chapo || note || $slots.default" class="grid gap-6" :class="$slots.visuel ? '' : 'md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:gap-12'">
        <p v-if="chapo" class="m-0 max-w-[34ch] font-(family-name:--font-titre) text-[clamp(1.25rem,2.4vw,1.75rem)] leading-snug text-encre">
          {{ chapo }}
        </p>
        <div class="flex flex-col gap-3 text-texte-secondaire">
          <p v-if="note" class="m-0 max-w-[52ch]">
            {{ note }}
          </p>
          <slot />
        </div>
      </div>
    </div>
    <div v-if="$slots.visuel" class="hidden lg:block">
      <slot name="visuel" />
    </div>
  </header>
</template>
