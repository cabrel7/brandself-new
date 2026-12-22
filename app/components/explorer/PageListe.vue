<script setup lang="ts">
import type { PageListeDTO } from '#shared/dto/explorer'
import type { EntreeListeExplorer, PaginationExplorer } from '~/utils/explorer-liste'
import type { ElementFilExplorer } from '~/utils/explorer-seo'
import { libelleNombreProfessionnels } from '~/utils/explorer-seo'

// Corps commun des pages de catégorie, de pays et de ville : fil d'Ariane, UN h1, sous-niveaux, liste paginée.
// Lecture seule : tout ce qui s'affiche vient des props (le même tableau nourrit le JSON-LD).
defineProps<{
  donnees: PageListeDTO
  fil: readonly ElementFilExplorer[]
  enfants: readonly EntreeListeExplorer[]
  titreEnfants: string
  pagination: PaginationExplorer | null
}>()
</script>

<template>
  <div class="flex flex-col gap-8">
    <ExplorerFilAriane :elements="fil" />

    <header class="flex flex-col gap-3">
      <h1 class="m-0 text-balance font-(family-name:--font-titre) text-(length:--fs-32) leading-[1.1] font-medium md:text-(length:--fs-48)">
        {{ donnees.titre }}
      </h1>
      <p v-if="donnees.description" class="m-0 max-w-prose text-(length:--fs-16) text-texte-secondaire">
        {{ donnees.description }}
      </p>
      <p class="m-0 text-(length:--fs-14) font-semibold text-accent-texte">
        {{ libelleNombreProfessionnels(donnees.total) }}
      </p>
    </header>

    <section v-if="enfants.length > 0" class="flex flex-col gap-3" aria-labelledby="titre-enfants">
      <h2 id="titre-enfants" class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) font-medium">
        {{ titreEnfants }}
      </h2>
      <ExplorerListeCategories :entrees="enfants" />
    </section>

    <ExplorerListeVitrines :vitrines="donnees.vitrines" :pagination="pagination" />
  </div>
</template>
