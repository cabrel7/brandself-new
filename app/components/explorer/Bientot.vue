<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import type { EntreeListeExplorer } from '~/utils/explorer-liste'

// Lieu ou catégorie ouverts mais encore sans vitrine : un accueil, pas une impasse. Les voisins qui ont des vitrines d'abord, puis de vraies personnes.
defineProps<{
  titre: string
  message: string
  href: string
  libelle: string
  voisins: readonly EntreeListeExplorer[]
  titreVoisins: string
  vitrines: readonly CarteVitrineDTO[]
}>()
</script>

<template>
  <div>
    <section v-if="voisins.length > 0" class="mb-14 bg-accent-doux px-5 py-8 md:px-10 md:py-10" aria-labelledby="titre-voisins">
      <h2 id="titre-voisins" class="m-0 mb-3 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-encre">
        {{ titreVoisins }}
      </h2>
      <ExplorerListeCategories :entrees="voisins" class="[&_span]:text-encre!" />
    </section>
    <ExplorerEtatVide :titre="titre" :message="message" :href="href" :libelle="libelle" :vitrines="vitrines" appel />
  </div>
</template>
