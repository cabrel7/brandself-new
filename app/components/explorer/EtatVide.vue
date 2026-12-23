<script setup lang="ts">
import { CHEMIN_CREER_VITRINE } from '~/utils/explorer-nav'

// État vide soigné : grand titre explicite, icône dans un cercle teinté, phrase honnête, appel à créer sa vitrine (jamais de faux contenu).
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
  <div class="flex flex-col items-start gap-4 rounded-(--rayon-carte) bg-surface px-6 py-10 md:px-12 md:py-14">
    <span class="grid size-16 place-items-center rounded-full bg-accent-doux text-accent-texte" aria-hidden="true">
      <UIcon :name="icone" class="size-8" />
    </span>
    <p class="m-0 max-w-2xl text-balance font-(family-name:--font-titre) text-[clamp(1.75rem,4vw,3rem)] leading-[1.08] font-medium tracking-[-0.02em]">
      {{ titre }}
    </p>
    <p class="m-0 max-w-xl text-texte-secondaire">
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
