<script setup lang="ts">
import type { EnfantExplorerDTO } from '#shared/dto/explorer'
import { cheminCategorie } from '#shared/explorer'
import { ANCRE_DOMAINES } from '~/utils/explorer-nav'
import { libelleNombreVitrines } from '~/utils/explorer-seo'

// « Tous les domaines » : la liste complète des domaines qui ont des vitrines, en colonnes de liens simples. Garantit que chaque
// domaine reste atteignable depuis l'accueil, même quand aucun besoin n'y mène.
defineProps<{ domaines: readonly EnfantExplorerDTO[] }>()

const TEXTES = { titre: 'Tous les domaines', aide: 'Parcourez les professionnels par domaine d’activité.' } as const
</script>

<template>
  <section :id="ANCRE_DOMAINES" class="mx-auto w-full max-w-290 scroll-mt-20 px-4 py-14 md:px-6 md:py-20" aria-labelledby="titre-domaines">
    <ExplorerTitreRubrique id="titre-domaines" :titre="TEXTES.titre" :aide="TEXTES.aide" />
    <ul class="m-0 list-none gap-x-10 p-0 sm:columns-2 lg:columns-3">
      <li v-for="domaine in domaines" :key="domaine.slug" class="m-0 break-inside-avoid border-b border-bordure">
        <NuxtLink :to="cheminCategorie(domaine.slug)" class="flex min-h-14 items-center justify-between gap-4 text-encre no-underline transition-colors hover:text-accent-texte">
          <span class="font-(family-name:--font-titre) text-(length:--fs-20) font-medium">{{ domaine.libelle }}</span>
          <span class="shrink-0 text-(length:--fs-14) text-texte-secondaire">{{ libelleNombreVitrines(domaine.nombre) }}</span>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
