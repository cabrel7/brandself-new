<script setup lang="ts">
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { serviceDetailHref } from '#shared/services'
import { libellePastillePrix } from '~/utils/explorer-accueil'
import { delaiService } from '~/utils/explorer-budget'

// Un groupe de services (une tranche de budget) : deux dispositions qui alternent. `cartes` : grille de cartes horizontales (image à
// gauche) ; `vedette` : le premier service en grande carte sombre sur photo, les suivants en lignes. Chaque service est un lien natif.
const props = defineProps<{ services: readonly CarteServiceExplorerDTO[], disposition: 'cartes' | 'vedette' }>()

const vedette = computed(() => (props.disposition === 'vedette' ? props.services[0] ?? null : null))
const suite = computed(() => (vedette.value ? props.services.slice(1) : props.services))
const auteur = (service: CarteServiceExplorerDTO): string => [service.vitrine.nomAffiche, service.vitrine.ville].filter(Boolean).join(' · ')
</script>

<template>
  <div :class="vedette ? 'grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]' : ''">
    <article v-if="vedette" class="group relative isolate flex min-h-96 flex-col justify-end overflow-hidden rounded-(--rayon-carte) bg-(--nuit) p-6 text-(--sur-nuit) [--focus-couleur:var(--accent-doux)]">
      <ExplorerImage :media="vedette.image" sizes="(min-width: 1024px) 55vw, 100vw" class="absolute inset-0 -z-10 size-full object-cover" />
      <span class="absolute inset-0 -z-10 bg-linear-to-t from-[color-mix(in_srgb,var(--nuit)_94%,transparent)] via-[color-mix(in_srgb,var(--nuit)_50%,transparent)] to-transparent" aria-hidden="true" />
      <span class="mb-3 w-fit rounded-full bg-champ px-3 py-1 text-(length:--fs-14) font-semibold text-encre">{{ libellePastillePrix(vedette) }}</span>
      <h3 class="m-0 font-(family-name:--font-titre) text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-medium">
        <NuxtLink :to="serviceDetailHref(vedette.vitrine.username, vedette.slug)" class="text-(--sur-nuit) no-underline after:absolute after:inset-0 after:content-['']">
          {{ vedette.titre }}
        </NuxtLink>
      </h3>
      <p class="m-0 mt-2 text-(--sur-nuit-doux)">
        {{ vedette.inclus.join(', ') }}
      </p>
      <p class="m-0 mt-3 text-(length:--fs-14) font-semibold">
        {{ auteur(vedette) }} · {{ delaiService(vedette.dureeMin) }}
      </p>
    </article>

    <ul
      v-if="suite.length > 0"
      class="m-0 list-none p-0"
      :class="vedette ? 'flex flex-col' : 'grid gap-4 md:grid-cols-2 lg:grid-cols-3'"
    >
      <li v-for="service in suite" :key="`${service.vitrine.username}-${service.slug}`" class="group relative m-0" :class="vedette ? 'flex min-h-20 items-center gap-4 border-b border-bordure py-3' : 'flex flex-col overflow-hidden rounded-(--rayon-carte) border border-bordure bg-champ sm:flex-row'">
        <div class="shrink-0 overflow-hidden bg-accent-doux" :class="vedette ? 'size-14 rounded-(--rayon-interne)' : 'aspect-4/3 sm:aspect-auto sm:w-36'">
          <ExplorerImage :media="service.image" sizes="144px" class="size-full object-cover" />
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-1" :class="vedette ? 'sm:flex-row sm:items-center sm:justify-between sm:gap-4' : 'p-4'">
          <div class="min-w-0">
            <h3 class="m-0 text-(length:--fs-16) font-semibold text-encre">
              <NuxtLink :to="serviceDetailHref(service.vitrine.username, service.slug)" data-focus="interne" class="text-encre no-underline after:absolute after:inset-0 after:content-['']">
                {{ service.titre }}
              </NuxtLink>
            </h3>
            <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
              {{ auteur(service) }}
            </p>
            <p v-if="!vedette && service.inclus.length > 0" class="m-0 mt-1 line-clamp-2 text-(length:--fs-14) text-texte-secondaire">
              {{ service.inclus.join(', ') }}
            </p>
          </div>
          <span class="w-fit shrink-0 rounded-full bg-surface px-3 py-1 text-(length:--fs-14) font-medium text-encre" :class="vedette ? '' : 'mt-2'">{{ libellePastillePrix(service) }}</span>
        </div>
      </li>
    </ul>
  </div>
</template>
