<script setup lang="ts">
import { NAV_EXPLORER_BAS, entreeActive } from '~/utils/explorer-nav'

// Barre d'onglets du bas (sous 1024 px : téléphone et tablette) : les entrées principales de la barre du haut, quatre au plus.
const TEXTE_NAVIGATION = 'Navigation d’Explorer, mobile'
const route = useRoute()
</script>

<template>
  <nav
    :aria-label="TEXTE_NAVIGATION"
    class="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-bordure bg-fond pb-[env(safe-area-inset-bottom)] lg:hidden"
  >
    <NuxtLink
      v-for="entree in NAV_EXPLORER_BAS"
      :key="entree.to"
      :to="entree.to"
      :aria-current="entreeActive(entree, route.path) ? 'page' : undefined"
      class="flex min-h-16 flex-col items-center justify-center gap-0.5 text-(length:--fs-12) no-underline transition-colors"
      :class="entreeActive(entree, route.path) ? 'font-bold text-accent-texte' : 'font-medium text-texte-secondaire hover:text-encre'"
    >
      <UIcon :name="entree.icone" class="size-6" aria-hidden="true" />
      {{ entree.court }}
    </NuxtLink>
  </nav>
</template>
