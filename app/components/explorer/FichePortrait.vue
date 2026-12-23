<script setup lang="ts">
import type { FicheProfessionnelExplorerDTO } from '#shared/dto/explorer'
import { realisationDetailHref } from '#shared/realisations'
import { libellePastillePrix } from '~/utils/explorer-accueil'

// Fiche d'un professionnel, en planche portrait : grande photo, nom, métier et ville, accroche, ses services avec leur prix,
// puis deux de ses réalisations. `inverse` : la photo passe à droite et les réalisations à gauche (alternance sur grand écran).
// Seules les données réelles sont montrées : ni disponibilité ni créneau, qui n'existent pas encore côté serveur.
const props = defineProps<{ fiche: FicheProfessionnelExplorerDTO, inverse?: boolean }>()

const TEXTES = { voir: 'Voir la vitrine', realisations: 'Réalisations', services: 'Services' } as const
const href = computed(() => `/${props.fiche.username}`)
const situation = computed(() => [props.fiche.metier, props.fiche.ville].filter(Boolean).join(' · '))
const avecRealisations = computed(() => props.fiche.realisations.length > 0)
</script>

<template>
  <article
    class="relative grid gap-6 border-t border-bordure py-10 md:py-14 lg:items-start lg:gap-10"
    :class="avecRealisations ? 'lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,0.95fr)]' : 'lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.6fr)]'"
  >
    <div class="aspect-4/5 overflow-hidden rounded-(--rayon-carte) bg-accent-doux md:max-w-md lg:max-w-none" :class="inverse ? 'lg:order-3' : ''">
      <ExplorerPortrait :vitrine="fiche" sizes="(min-width: 1024px) 30vw, (min-width: 768px) 448px, 100vw" />
    </div>

    <div class="min-w-0 lg:order-2">
      <h3 class="m-0 font-(family-name:--font-titre) text-[clamp(2rem,3.4vw,2.75rem)] leading-[1.05] font-medium tracking-[-0.02em] text-encre">
        {{ fiche.nomAffiche }}
      </h3>
      <p class="m-0 mt-2 font-medium text-encre">
        {{ situation }}
      </p>
      <p v-if="fiche.accroche" class="m-0 mt-4 max-w-[44ch] text-texte-secondaire">
        {{ fiche.accroche }}
      </p>
      <ul v-if="fiche.services.length > 0" class="m-0 mt-6 list-none border-t border-bordure p-0" :aria-label="TEXTES.services">
        <li v-for="service in fiche.services" :key="service.titre" class="m-0 flex min-h-14 items-center justify-between gap-4 border-b border-bordure py-3">
          <span class="min-w-0 text-encre">{{ service.titre }}</span>
          <span class="shrink-0 rounded-full bg-surface px-3 py-1 text-(length:--fs-14) font-medium text-encre">{{ libellePastillePrix(service) }}</span>
        </li>
      </ul>
      <div class="mt-6">
        <NuxtLink :to="href" class="inline-flex min-h-(--cible-tactile) items-center gap-2 rounded-full bg-accent px-6 font-semibold text-sur-accent no-underline transition-colors hover:bg-accent-texte">
          {{ TEXTES.voir }}
          <span class="sr-only"> : {{ fiche.nomAffiche }}</span>
          <UIcon name="i-ph-arrow-right" class="size-5" aria-hidden="true" />
        </NuxtLink>
      </div>
    </div>

    <div v-if="avecRealisations" class="lg:order-1" :class="inverse ? '' : 'lg:order-3'">
      <p class="m-0 mb-3 text-(length:--fs-12) font-bold tracking-widest text-texte-secondaire uppercase">
        {{ TEXTES.realisations }}
      </p>
      <ul class="m-0 grid list-none grid-cols-2 gap-3 p-0">
        <li v-for="realisation in fiche.realisations" :key="realisation.slug" class="group relative m-0 overflow-hidden rounded-(--rayon-interne) bg-accent-doux">
          <ExplorerImage :media="realisation.image" :alt="realisation.titre" sizes="(min-width: 1024px) 15vw, 45vw" class="aspect-square size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
          <p class="absolute inset-x-2 bottom-2 m-0 rounded-(--rayon-interne) bg-[color-mix(in_srgb,var(--nuit)_90%,transparent)] px-2.5 py-1.5 text-(length:--fs-12) leading-snug font-medium text-(--sur-nuit)">
            <NuxtLink :to="realisationDetailHref(fiche.username, realisation.slug)" class="text-(--sur-nuit) no-underline after:absolute after:inset-0 after:content-['']">
              {{ realisation.titre }}
            </NuxtLink>
          </p>
        </li>
      </ul>
    </div>
  </article>
</template>
