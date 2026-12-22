<script setup lang="ts">
import { hrefRechercheTerme } from '~/utils/explorer-besoins'
import type { CarteBesoin } from '~/utils/explorer-besoins'
import { libelleNombreVitrines } from '~/utils/explorer-seo'

// « Explorer par besoin » : un index numéroté des 13 domaines (taxonomie fixe, toujours affichée). Sur grand écran, un aperçu
// collant à droite suit la ligne survolée ou au focus : métiers du domaine (liens de recherche), nombre de vitrines seulement
// s'il est supérieur à zéro, lien vers le domaine. Mobile : la liste seule.
const TEXTES = { metiers: 'Métiers du domaine', voir: 'Explorer ce domaine', apercu: 'Aperçu du domaine' } as const
const props = defineProps<{ cartes: readonly CarteBesoin[] }>()

const actifSlug = ref<string | null>(null)
const actif = computed(() => props.cartes.find((carte) => carte.slug === actifSlug.value) ?? props.cartes[0])
const indexActif = computed(() => Math.max(0, props.cartes.findIndex((carte) => carte.slug === actif.value?.slug)))
const numero = (index: number): string => String(index + 1).padStart(2, '0')
</script>

<template>
  <div class="grid gap-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-16">
    <ol class="m-0 list-none border-t border-bordure p-0">
      <li
        v-for="(carte, index) in cartes"
        :key="carte.slug"
        :data-teinte="carte.teinte"
        class="m-0 border-b border-bordure"
        :class="{ 'lg:bg-(--teinte-fond)': carte.slug === actif?.slug }"
        @mouseenter="actifSlug = carte.slug"
      >
        <NuxtLink
          :to="carte.href"
          class="group flex min-h-18 items-center gap-4 px-2 py-4 text-encre no-underline transition-colors hover:bg-(--teinte-fond) focus-visible:bg-(--teinte-fond) md:gap-6 md:px-4"
          @focus="actifSlug = carte.slug"
        >
          <span class="w-7 shrink-0 text-(length:--fs-12) font-bold tracking-widest text-texte-secondaire">{{ numero(index) }}</span>
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="font-(family-name:--font-titre) text-(length:--fs-20) leading-tight font-medium md:text-(length:--fs-24)">{{ carte.besoin }}</span>
            <span v-if="carte.details" class="text-(length:--fs-14) text-texte-secondaire">{{ carte.details }}</span>
          </span>
          <span v-if="carte.nombre" class="hidden shrink-0 text-(length:--fs-14) font-semibold text-texte-secondaire sm:inline">{{ libelleNombreVitrines(carte.nombre) }}</span>
          <UIcon name="i-ph-arrow-right" class="size-5 shrink-0 text-texte-secondaire transition-transform duration-150 group-hover:translate-x-1 group-hover:text-accent motion-reduce:transition-none" aria-hidden="true" />
        </NuxtLink>
      </li>
    </ol>

    <aside v-if="actif" class="hidden lg:block" :aria-label="TEXTES.apercu">
      <div
        class="sticky top-24 flex flex-col gap-5 rounded-(--rayon-carte) bg-(--teinte-fond) p-8 transition-colors duration-200 motion-reduce:transition-none"
        :data-teinte="actif.teinte"
      >
        <p class="m-0 flex items-center gap-3 text-(length:--fs-12) font-bold tracking-widest text-(--teinte-fort)">
          <UIcon :name="actif.icone" class="size-6" aria-hidden="true" />
          {{ numero(indexActif) }}
        </p>
        <div>
          <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-medium text-encre">
            {{ actif.besoin }}
          </p>
          <p v-if="actif.details" class="m-0 mt-2 text-(length:--fs-14) text-texte-secondaire">
            {{ actif.details }}
          </p>
        </div>
        <div v-if="actif.metiers.length > 0">
          <p class="m-0 text-(length:--fs-12) font-bold tracking-widest text-texte-secondaire uppercase">
            {{ TEXTES.metiers }}
          </p>
          <ul class="m-0 mt-1 list-none p-0">
            <li v-for="metier in actif.metiers" :key="metier" class="m-0 border-b border-bordure last:border-b-0">
              <NuxtLink
                :to="hrefRechercheTerme(metier)"
                class="flex min-h-(--cible-tactile) items-center text-(length:--fs-16) font-medium text-encre no-underline hover:text-accent-texte"
              >
                {{ metier }}
              </NuxtLink>
            </li>
          </ul>
        </div>
        <p v-if="actif.nombre" class="m-0 text-(length:--fs-14) font-semibold text-encre">
          {{ libelleNombreVitrines(actif.nombre) }}
        </p>
        <NuxtLink :to="actif.href" class="inline-flex min-h-(--cible-tactile) items-center gap-2 font-semibold text-accent-texte no-underline hover:underline">
          {{ TEXTES.voir }}
          <UIcon name="i-ph-arrow-right" class="size-4" aria-hidden="true" />
        </NuxtLink>
      </div>
    </aside>
  </div>
</template>
