<script setup lang="ts">
import { EXPLORER_CHEMIN } from '#shared/explorer'
import type { EntreeLieuRecherche } from '~/utils/explorer-liste'

// Hero d'Explorer : kicker, titre uniforme (le seul h1), sous-titre, grande recherche (formulaire GET sans JavaScript).
// Fond : dégradé statique (rendu serveur), puis « les fils qui se rejoignent » (canvas, client seulement, image fixe si mouvement
// réduit). Bureau : la vague reste à droite du texte (le canvas est estompé à gauche, un voile de la couleur du fond garde le
// contraste AA). Mobile : la vague occupe sa propre zone, sous le texte, hors de la barre d'onglets du bas.
defineProps<{ lieux: readonly EntreeLieuRecherche[] }>()

const TEXTES = {
  kicker: 'Le hub professionnel',
  titre: 'Les bonnes personnes. Pour les bons projets.',
  sousTitre: 'Explorez les vitrines de professionnels, de Douala à Dakar : ce qu’ils font, ce qu’ils ont réalisé, ce qu’ils proposent.',
  frequent: 'Souvent cherché',
  legende: 'Chaque fil, un besoin. Chaque point, une vitrine.',
} as const

const FREQUENTS = ['Photographe', 'Avocat', 'Développeur web'] as const
const hrefFrequent = (terme: string): string => `${EXPLORER_CHEMIN}/recherche?${new URLSearchParams({ q: terme }).toString()}`
</script>

<template>
  <section class="relative isolate overflow-clip bg-linear-to-br from-fond from-40% to-accent-doux" aria-labelledby="titre-explorer">
    <ExplorerFils />
    <div class="pointer-events-none absolute inset-0 -z-10 hidden bg-[linear-gradient(to_right,var(--fond)_0%,var(--fond)_48%,transparent_60%)] lg:block" aria-hidden="true" />

    <div class="mx-auto w-full max-w-290 px-4 pt-8 pb-44 md:px-6 md:pt-10 lg:min-h-155 lg:pt-24 lg:pb-30">
      <p class="m-0 flex items-center gap-2.5 text-(length:--fs-12) font-bold tracking-[0.12em] text-accent-texte uppercase">
        <span class="h-0.5 w-7 bg-current" aria-hidden="true" />
        {{ TEXTES.kicker }}
      </p>
      <h1
        id="titre-explorer"
        class="mt-5 mb-0 max-w-[11ch] font-(family-name:--font-titre) text-[clamp(2.75rem,10.5vw,4.75rem)] leading-[0.98] font-medium tracking-[-0.035em] text-encre"
      >
        {{ TEXTES.titre }}
      </h1>
      <p class="mt-6 mb-0 max-w-[40ch] text-[clamp(1.0625rem,2.1vw,1.25rem)] text-texte-secondaire">
        {{ TEXTES.sousTitre }}
      </p>
      <div class="mt-8 max-w-2xl lg:max-w-xl">
        <ExplorerChampRecherche :lieux="lieux" />
      </div>
      <p class="mt-5 mb-0 flex flex-wrap items-center gap-x-4 text-(length:--fs-14) text-texte-secondaire">
        {{ TEXTES.frequent }}
        <a
          v-for="terme in FREQUENTS"
          :key="terme"
          :href="hrefFrequent(terme)"
          class="inline-flex min-h-(--cible-tactile) items-center font-medium text-encre underline decoration-bordure underline-offset-4 hover:decoration-accent"
        >{{ terme }}</a>
      </p>
      <p class="absolute right-4 bottom-5 m-0 hidden max-w-[30ch] text-right text-(length:--fs-12) text-texte-secondaire md:right-6 lg:block" aria-hidden="true">
        {{ TEXTES.legende }}
      </p>
    </div>
  </section>
</template>
