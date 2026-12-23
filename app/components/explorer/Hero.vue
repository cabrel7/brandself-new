<script setup lang="ts">
import { EXPLORER_CHEMIN } from '#shared/explorer'
import type { EntreeLieuRecherche } from '~/utils/explorer-liste'

// Hero d'Explorer, sombre : surtitre, titre uniforme (le seul h1), sous-titre, recherche (formulaire GET sans JavaScript),
// recherches fréquentes. Le fond est uni (couleur de la bande sombre) : le texte est lisible sans JavaScript. Les fils animés
// (canvas, client seulement) couvrent toute la largeur derrière le texte ; chaque ligne marquée `data-masque` les estompe.
defineProps<{ lieux: readonly EntreeLieuRecherche[] }>()

const TEXTES = {
  kicker: 'Le hub des professionnels',
  titre: 'Les bonnes personnes. Pour les bons projets.',
  sousTitre: 'Explorez les vitrines de professionnels, de Douala à Dakar : ce qu’ils font, ce qu’ils ont réalisé, ce qu’ils proposent.',
  frequent: 'Souvent cherché :',
} as const

interface RechercheFrequente {
  libelle: string
  terme: string
  ville?: string
}

const FREQUENTES: readonly RechercheFrequente[] = [
  { libelle: 'photographe à Douala', terme: 'photographe', ville: 'douala' },
  { libelle: 'avocat à Abidjan', terme: 'avocat', ville: 'abidjan' },
  { libelle: 'développeur', terme: 'développeur' },
]

function hrefFrequente(recherche: RechercheFrequente): string {
  const params = new URLSearchParams({ q: recherche.terme })
  if (recherche.ville) params.set('ville', recherche.ville)
  return `${EXPLORER_CHEMIN}/recherche?${params.toString()}`
}
</script>

<template>
  <section class="relative isolate overflow-hidden bg-(--nuit) text-(--sur-nuit) [--focus-couleur:var(--accent-doux)]" aria-labelledby="titre-explorer">
    <ExplorerFils />

    <div class="mx-auto w-full max-w-290 px-4 pt-22 pb-26 md:px-6 md:pt-28 md:pb-28">
      <div class="max-w-176">
        <p data-masque="surtitre" class="m-0 inline-flex items-center gap-3 text-(length:--fs-12) font-bold tracking-[0.16em] text-accent-doux uppercase">
          <span class="h-0.5 w-8 rounded-full bg-current" aria-hidden="true" />
          {{ TEXTES.kicker }}
        </p>
        <h1
          id="titre-explorer"
          data-masque="titre"
          class="mt-5 mb-0 font-(family-name:--font-titre) text-[clamp(2.75rem,9.4vw,5.5rem)] leading-[0.98] font-normal tracking-[-0.035em] text-(--sur-nuit)"
        >
          {{ TEXTES.titre }}
        </h1>
        <p data-masque="texte" class="mt-6 mb-0 max-w-xl text-[clamp(1.0625rem,2.2vw,1.25rem)] text-(--sur-nuit-doux)">
          {{ TEXTES.sousTitre }}
        </p>
      </div>
      <div class="mt-8 max-w-176">
        <ExplorerChampRecherche :lieux="lieux" sombre />
      </div>
      <p data-masque="texte" class="mt-5 mb-0 flex flex-wrap items-center gap-x-2 text-(length:--fs-14) text-(--sur-nuit-doux)">
        {{ TEXTES.frequent }}
        <a
          v-for="recherche in FREQUENTES"
          :key="recherche.libelle"
          :href="hrefFrequente(recherche)"
          class="inline-flex min-h-(--cible-tactile) items-center px-2 font-medium text-(--sur-nuit) underline decoration-(--nuit-bordure) underline-offset-[0.3em] hover:decoration-accent-doux"
        >{{ recherche.libelle }}</a>
      </p>
    </div>
  </section>
</template>
