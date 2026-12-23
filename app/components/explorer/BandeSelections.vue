<script setup lang="ts">
import type { SelectionExplorerDTO } from '#shared/dto/explorer'
import { cheminCategorie } from '#shared/explorer'
import { hrefSelection } from '~/utils/explorer-accueil'
import { libelleNombreVitrines } from '~/utils/explorer-seo'

// Sélections : une bande sombre, des parcours prêts à l'emploi (un projet qui demande plusieurs métiers). Le titre mène au premier
// métier ; chaque métier est aussi un lien à part (jamais de lien dans un lien).
defineProps<{ selections: readonly SelectionExplorerDTO[] }>()

const TEXTES = {
  titre: 'Sélections',
  aide: 'Des parcours prêts à l’emploi : les métiers qu’il faut réunir pour un projet précis.',
  metiers: 'Métiers de la sélection',
} as const

const numero = (index: number): string => String(index + 1).padStart(2, '0')
</script>

<template>
  <section class="bg-(--nuit) py-14 text-(--sur-nuit) [--focus-couleur:var(--accent-doux)] md:py-20" aria-labelledby="titre-selections">
    <div class="mx-auto grid w-full max-w-290 gap-10 px-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
      <div>
        <h2 id="titre-selections" class="m-0 font-(family-name:--font-titre) text-[clamp(1.875rem,3.6vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em] text-(--sur-nuit)">
          {{ TEXTES.titre }}
        </h2>
        <p class="m-0 mt-3 max-w-[34ch] text-(--sur-nuit-doux)">
          {{ TEXTES.aide }}
        </p>
      </div>
      <ul class="m-0 grid list-none gap-x-10 p-0 md:grid-cols-2">
        <li v-for="(selection, index) in selections" :key="selection.slug" class="m-0 border-t border-(--nuit-bordure) py-6">
          <p class="m-0 flex items-center justify-between text-(length:--fs-12) font-bold tracking-widest text-(--sur-nuit-doux)">
            {{ numero(index) }}
            <span class="font-medium tracking-normal">{{ libelleNombreVitrines(selection.nombre) }}</span>
          </p>
          <h3 class="m-0 mt-3 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-medium">
            <NuxtLink :to="hrefSelection(selection)" class="inline-flex min-h-(--cible-tactile) items-center gap-2 text-(--sur-nuit) no-underline hover:text-accent-doux">
              {{ selection.titre }}
              <UIcon name="i-ph-arrow-up-right" class="size-5 shrink-0" aria-hidden="true" />
            </NuxtLink>
          </h3>
          <p class="m-0 mt-1 text-(length:--fs-14) text-(--sur-nuit-doux)">
            {{ selection.description }}
          </p>
          <ul v-if="selection.metiers.length > 0" class="m-0 mt-3 flex list-none flex-wrap gap-x-1 p-0" :aria-label="TEXTES.metiers">
            <li v-for="metier in selection.metiers" :key="metier.slug" class="m-0">
              <NuxtLink :to="cheminCategorie(metier.slug)" class="inline-flex min-h-(--cible-tactile) items-center rounded-full px-3 text-(length:--fs-14) font-medium text-(--sur-nuit) underline decoration-(--nuit-bordure) underline-offset-[0.3em] hover:decoration-accent-doux">
                {{ metier.libelle }}
              </NuxtLink>
            </li>
          </ul>
        </li>
      </ul>
    </div>
  </section>
</template>
