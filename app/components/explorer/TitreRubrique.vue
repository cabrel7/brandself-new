<script setup lang="ts">
// En-tête d'une rubrique de l'accueil : grand titre uniforme (h2), phrase d'aide, et à droite (slot) un lien ou des flèches.
// `surNuit` : texte clair, pour une bande sombre.
defineProps<{ id: string, titre: string, aide?: string, surNuit?: boolean }>()
</script>

<template>
  <div class="mb-8 flex flex-col gap-4 md:mb-10 md:flex-row md:items-end md:justify-between md:gap-8">
    <div class="max-w-xl">
      <h2 :id="id" class="m-0 font-(family-name:--font-titre) text-[clamp(1.875rem,3.6vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em]" :class="surNuit ? 'text-(--sur-nuit)' : 'text-encre'">
        {{ titre }}
      </h2>
      <p v-if="aide" class="m-0 mt-3" :class="surNuit ? 'text-(--sur-nuit-doux)' : 'text-texte-secondaire'">
        {{ aide }}
      </p>
    </div>
    <div v-if="$slots.default" class="flex shrink-0 items-center gap-3">
      <slot />
    </div>
  </div>
</template>
