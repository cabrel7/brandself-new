<script setup lang="ts">
// Cadre commun des pages d'Explorer : barre du haut, contenu, pied de page sombre, barre d'onglets du bas (sous 1024 px).
// `libre` : le contenu gère lui-même ses largeurs (accueil, avec son hero pleine largeur) ; sinon colonne centrée.
withDefaults(defineProps<{ libre?: boolean }>(), { libre: false })
</script>

<template>
  <div class="explorer-cadre bg-fond pb-[calc(4rem+env(safe-area-inset-bottom))] text-encre lg:pb-0">
    <ExplorerEntete />
    <main id="haut" :class="libre ? '' : 'mx-auto w-full max-w-290 px-4 py-8 md:px-6 md:py-12'">
      <slot />
    </main>
    <ExplorerPied />
    <ExplorerBarreBasse />
  </div>
</template>
