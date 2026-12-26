<script setup lang="ts">
import type { EnfantExplorerDTO } from '#shared/dto/explorer'
import { cheminCategorie } from '#shared/explorer'
import { ANCRE_DOMAINES } from '~/utils/explorer-nav'
import { libelleNombreVitrines } from '~/utils/explorer-seo'

// « Tous les domaines » : la liste COMPLÈTE des domaines ouverts, en colonnes de liens simples. Un domaine encore sans vitrine y figure aussi (sa page
// dit « Bientôt »), sans compteur : on n'affiche jamais « 0 vitrine ».
defineProps<{ domaines: readonly EnfantExplorerDTO[] }>()

const TEXTE_TITRE = 'Tous les domaines'
</script>

<template>
  <section :id="ANCRE_DOMAINES" class="mx-auto w-full max-w-290 scroll-mt-20 px-4 py-14 md:px-6 md:py-20" aria-labelledby="titre-domaines">
    <ExplorerTitreRubrique id="titre-domaines" :titre="TEXTE_TITRE" />
    <ul class="m-0 list-none gap-x-12 p-0 md:columns-2">
      <li v-for="domaine in domaines" :key="domaine.slug" class="m-0 break-inside-avoid border-b border-bordure">
        <NuxtLink :to="cheminCategorie(domaine.slug)" class="group flex min-h-16 items-baseline justify-between gap-4 py-3 text-encre no-underline">
          <span class="font-(family-name:--font-titre) text-[clamp(1.25rem,2.2vw,1.625rem)] leading-tight font-medium decoration-1 underline-offset-4 group-hover:underline">{{ domaine.libelle }}</span>
          <span v-if="domaine.nombre > 0" class="shrink-0 text-(length:--fs-14) text-texte-secondaire">{{ libelleNombreVitrines(domaine.nombre) }}</span>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
