<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import type { RechercheFrequente } from '~/utils/explorer-accueil'
import type { EntreeLieuRecherche } from '~/utils/explorer-liste'

// Hero d'Explorer, sombre : titre uniforme (le seul h1), sous-titre, recherche (formulaire GET sans JavaScript), des visages réels, puis des
// recherches tirées des vitrines présentes. Le fond est uni (couleur de la bande sombre) : le texte est lisible sans JavaScript. Les fils animés
// (canvas, client seulement) couvrent toute la largeur derrière le texte ; chaque ligne marquée `data-masque` les estompe.
defineProps<{
  lieux: readonly EntreeLieuRecherche[]
  frequentes: readonly RechercheFrequente[]
  visages: readonly CarteVitrineDTO[]
}>()

const TEXTES = {
  kicker: 'Le hub des professionnels',
  titre: 'Les bonnes personnes. Pour les bons projets.',
  sousTitre: 'Explorez les vitrines de professionnels, de Douala à Dakar : ce qu’ils font, ce qu’ils ont réalisé, ce qu’ils proposent.',
  frequent: 'Souvent cherché :',
} as const
</script>

<template>
  <section class="relative isolate overflow-hidden bg-(--nuit) text-(--sur-nuit) [--focus-couleur:var(--accent-doux)]" aria-labelledby="titre-explorer">
    <ExplorerFils />

    <div class="mx-auto w-full max-w-290 px-4 pt-8 pb-10 md:px-6 md:pt-14 md:pb-14">
      <p data-masque="surtitre" class="m-0 w-fit text-(length:--fs-14) font-semibold text-accent-doux uppercase">
        {{ TEXTES.kicker }}
      </p>
      <h1
        id="titre-explorer"
        data-masque="titre"
        class="mt-3 mb-0 text-balance font-(family-name:--font-titre) text-[clamp(2.75rem,6.5vw,5.25rem)] leading-[1.06] font-normal tracking-[-0.035em] text-(--sur-nuit)"
      >
        {{ TEXTES.titre }}
      </h1>
      <p data-masque="texte" class="mt-4 mb-0 max-w-xl text-[clamp(1.0625rem,2.2vw,1.25rem)] text-(--sur-nuit-doux) md:mt-5">
        {{ TEXTES.sousTitre }}
      </p>
      <div data-masque="champ" class="mt-6 max-w-176 md:mt-7">
        <ExplorerChampRecherche :lieux="lieux" sombre />
      </div>
      <ExplorerVisages v-if="visages.length > 0" :vitrines="visages" class="mt-6 md:mt-8" />
      <p v-if="frequentes.length > 0" data-masque="texte" class="mt-4 mb-0 flex flex-wrap items-center gap-x-2 text-(length:--fs-14) text-(--sur-nuit-doux)">
        {{ TEXTES.frequent }}
        <a
          v-for="recherche in frequentes"
          :key="recherche.href"
          :href="recherche.href"
          class="inline-flex min-h-(--cible-tactile) items-center px-2 font-medium text-(--sur-nuit) underline decoration-(--sur-nuit-doux) underline-offset-[0.3em] hover:decoration-accent-doux"
        >{{ recherche.libelle }}</a>
      </p>
    </div>
  </section>
</template>
