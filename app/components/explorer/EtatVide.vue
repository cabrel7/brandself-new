<script setup lang="ts">
import { CHEMIN_CREER_VITRINE } from '~/utils/explorer-nav'

// État vide soigné : icône dans un cercle teinté, phrase honnête, appel à créer sa vitrine (jamais de faux contenu).
withDefaults(defineProps<{
  titre: string
  message: string
  icone?: string
  /** Lien secondaire facultatif (ex. parcourir les catégories). */
  hrefSecondaire?: string
  libelleSecondaire?: string
  /** Affiche « Créer ma vitrine » (vrai par défaut). */
  appel?: boolean
}>(), { appel: true, icone: 'i-ph-binoculars', hrefSecondaire: undefined, libelleSecondaire: undefined })

const TEXTES = { creer: 'Créer ma vitrine' } as const
</script>

<template>
  <div class="flex flex-col items-center gap-4 rounded-(--rayon-carte) border border-dashed border-bordure bg-surface px-6 py-10 text-center md:py-14">
    <span class="grid size-16 place-items-center rounded-full bg-accent-doux text-accent-texte" aria-hidden="true">
      <UIcon :name="icone" class="size-8" />
    </span>
    <p class="m-0 max-w-md text-balance font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-semibold">
      {{ titre }}
    </p>
    <p class="m-0 max-w-md text-texte-secondaire">
      {{ message }}
    </p>
    <div class="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
      <BsButton v-if="appel" :to="CHEMIN_CREER_VITRINE">
        {{ TEXTES.creer }}
      </BsButton>
      <BsButton v-if="hrefSecondaire && libelleSecondaire" :to="hrefSecondaire" variant="contour">
        {{ libelleSecondaire }}
      </BsButton>
    </div>
  </div>
</template>
