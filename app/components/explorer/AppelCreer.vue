<script setup lang="ts">
import { CHEMIN_CREER_VITRINE } from '~/utils/explorer-nav'

// Appel final : les professionnels qui lisent la page sont invités à créer leur vitrine.
const TEXTES = {
  titre: 'Faites découvrir votre expertise',
  texte: 'Vos services, vos réalisations et votre agenda, à une adresse à votre nom.',
  action: 'Créer ma vitrine',
  mention: 'Gratuit pour commencer.',
} as const
const LIGNES = 22
</script>

<template>
  <div class="relative isolate overflow-hidden rounded-(--rayon-carte) bg-accent px-6 py-12 text-sur-accent md:px-14 md:py-16">
    <svg class="pointer-events-none absolute -top-5 -right-10 -z-10 h-85 w-130 opacity-30" viewBox="0 0 520 340" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="1.2">
        <path v-for="i in LIGNES" :key="i" :d="`M-10 ${10 + (i - 1) * 15} C 160 ${10 + (i - 1) * 15}, 260 170, 360 170 S 540 ${340 - 10 - (i - 1) * 15}, 560 ${340 - 10 - (i - 1) * 15}`" />
      </g>
      <circle cx="360" cy="170" r="7" fill="currentColor" />
    </svg>
    <div class="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
      <div class="max-w-xl">
        <h2 class="m-0 font-(family-name:--font-titre) text-[clamp(2rem,5vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.02em]">
          {{ TEXTES.titre }}
        </h2>
        <p class="m-0 mt-4 text-(length:--fs-20)">
          {{ TEXTES.texte }}
        </p>
      </div>
      <div class="flex flex-col items-start gap-2">
        <NuxtLink :to="CHEMIN_CREER_VITRINE" class="inline-flex min-h-(--hauteur-controle) items-center gap-2 rounded-full bg-sur-accent px-7 font-semibold text-accent-texte no-underline transition-opacity hover:opacity-90">
          {{ TEXTES.action }}
          <UIcon name="i-ph-arrow-right" class="size-5" aria-hidden="true" />
        </NuxtLink>
        <p class="m-0 text-(length:--fs-14)">
          {{ TEXTES.mention }}
        </p>
      </div>
    </div>
  </div>
</template>
