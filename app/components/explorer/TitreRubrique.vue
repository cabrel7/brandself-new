<script setup lang="ts">
// En-tête d'une rubrique de l'accueil : surtitre filet, grand titre uniforme (h2), aide, lien d'action facultatif (slot).
// `surNuit` : texte clair, pour une rubrique sombre.
defineProps<{ id: string, surtitre: string, titre: string, aide?: string, surNuit?: boolean }>()
</script>

<template>
  <div class="mb-8 grid gap-3 md:mb-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
    <div>
      <p class="m-0 mb-3 flex items-center gap-2.5 text-(length:--fs-12) font-bold tracking-[0.1em] uppercase" :class="surNuit ? 'text-(--sur-nuit-doux)' : 'text-accent-texte'">
        <span class="h-0.5 w-6 bg-current" aria-hidden="true" />
        {{ surtitre }}
      </p>
      <h2 :id="id" class="m-0 font-(family-name:--font-titre) text-[clamp(2rem,4.6vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.02em]" :class="surNuit ? 'text-(--sur-nuit)' : 'text-encre'">
        {{ titre }}
      </h2>
      <p v-if="aide" class="m-0 mt-3 max-w-[52ch]" :class="surNuit ? 'text-(--sur-nuit-doux)' : 'text-texte-secondaire'">
        {{ aide }}
      </p>
    </div>
    <slot />
  </div>
</template>
