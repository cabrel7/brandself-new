<script setup lang="ts">
// Cadre commun des pages d'Explorer : barre du haut, contenu, pied de page marketing, barre d'onglets du bas (mobile).
// `libre` : le contenu gère lui-même ses largeurs (accueil, avec son hero pleine largeur) ; sinon colonne centrée.
withDefaults(defineProps<{ libre?: boolean }>(), { libre: false })
</script>

<template>
  <div class="bg-fond pb-[calc(4rem+env(safe-area-inset-bottom))] text-encre md:pb-0">
    <ExplorerEntete />
    <main id="haut" :class="libre ? '' : 'mx-auto w-full max-w-290 px-4 py-8 md:px-6 md:py-12'">
      <slot />
    </main>
    <MarketingPied />
    <ExplorerBarreBasse />
  </div>
</template>
