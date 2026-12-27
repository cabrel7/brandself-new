<script setup lang="ts">
export interface FiltreActif {
  libelle: string
  /** Adresse de la même page SANS ce filtre. */
  href: string
}

// Filtres en cours, chacun retirable d'un geste : de vrais liens (fonctionnent sans JavaScript), jamais un état caché.
// `toutDouble` : le lien de fin fait la même chose que l'unique filtre ; sur téléphone, le filtre suffit.
defineProps<{ filtres: readonly FiltreActif[], hrefTout?: string, libelleTout?: string, toutDouble?: boolean }>()

const TEXTES = { label: 'Filtres en cours', retirer: 'Retirer le filtre' } as const
</script>

<template>
  <ul class="m-0 flex list-none flex-wrap items-center gap-2 p-0" :aria-label="TEXTES.label">
    <li v-for="filtre in filtres" :key="filtre.libelle" class="m-0">
      <NuxtLink :to="filtre.href" aria-current-value="false" class="inline-flex min-h-(--cible-tactile) items-center gap-2 rounded-(--rayon-interne) bg-encre pr-3 pl-4 font-medium text-fond no-underline transition-opacity hover:opacity-85">
        <span class="sr-only">{{ TEXTES.retirer }} : </span>{{ filtre.libelle }}
        <UIcon name="i-ph-x" class="size-4" aria-hidden="true" />
      </NuxtLink>
    </li>
    <li v-if="hrefTout && libelleTout" class="m-0" :class="toutDouble ? 'max-md:hidden' : ''">
      <NuxtLink :to="hrefTout" aria-current-value="false" class="inline-flex min-h-(--cible-tactile) items-center px-2 font-semibold text-accent-texte underline underline-offset-4">
        {{ libelleTout }}
      </NuxtLink>
    </li>
  </ul>
</template>
