<script setup lang="ts">
import type { FicheProfessionnelExplorerDTO } from '#shared/dto/explorer'
import { libellePastillePrix } from '~/utils/explorer-accueil'

// « À la une » : une vitrine mise en avant en composition éditoriale (sa réalisation en grand, son portrait en surimpression,
// ses services avec leur prix), puis deux autres vitrines en lignes horizontales. Tout vient de l'API ; aucune donnée inventée.
const props = defineProps<{ fiche: FicheProfessionnelExplorerDTO, voisines: readonly FicheProfessionnelExplorerDTO[] }>()

const TEXTES = {
  titre: 'À la une',
  aide: 'Une vitrine mise en avant chaque jour, choisie pour ses réalisations.',
  voir: 'Voir la vitrine',
  realisation: 'Réalisation',
} as const

const realisation = computed(() => props.fiche.realisations[0] ?? null)
const situation = (fiche: FicheProfessionnelExplorerDTO): string => [fiche.metier, fiche.ville].filter(Boolean).join(' · ')
const href = (fiche: FicheProfessionnelExplorerDTO): string => `/${fiche.username}`
</script>

<template>
  <section class="bg-surface py-14 md:py-20" aria-labelledby="titre-a-la-une">
    <div class="mx-auto w-full max-w-290 px-4 md:px-6">
      <ExplorerTitreRubrique id="titre-a-la-une" :titre="TEXTES.titre" :aide="TEXTES.aide" />

      <article class="relative grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
        <div class="relative pb-14 lg:pb-0">
          <div class="relative aspect-4/3 overflow-hidden rounded-(--rayon-carte) bg-accent-doux">
            <ExplorerImage
              v-if="realisation"
              :media="realisation.image"
              sizes="(min-width: 1024px) 55vw, 100vw"
              class="size-full object-cover"
            />
            <ExplorerPortrait v-else :vitrine="fiche" sizes="(min-width: 1024px) 55vw, 100vw" />
            <p v-if="realisation" class="absolute top-4 right-4 left-auto m-0 max-w-[80%] truncate rounded-full bg-[color-mix(in_srgb,var(--nuit)_88%,transparent)] px-3 py-1.5 text-(length:--fs-12) font-semibold text-(--sur-nuit)">
              <span class="sr-only">{{ TEXTES.realisation }} : </span>{{ realisation.titre }}
            </p>
          </div>
          <div v-if="realisation" class="absolute bottom-0 left-4 aspect-3/4 w-28 overflow-hidden rounded-(--rayon-interne) border-4 border-surface bg-accent-doux md:left-6 md:w-36 lg:bottom-[-1.5rem]">
            <ExplorerPortrait :vitrine="fiche" sizes="144px" />
          </div>
        </div>

        <div>
          <h3 class="m-0 font-(family-name:--font-titre) text-[clamp(2rem,4vw,3rem)] leading-[1.05] font-medium tracking-[-0.02em] text-encre">
            {{ fiche.nomAffiche }}
          </h3>
          <p class="m-0 mt-2 font-medium text-encre">
            {{ situation(fiche) }}
          </p>
          <p v-if="fiche.accroche" class="m-0 mt-4 max-w-[46ch] text-texte-secondaire">
            {{ fiche.accroche }}
          </p>
          <ul v-if="fiche.services.length > 0" class="m-0 mt-6 list-none border-t border-bordure p-0">
            <li v-for="service in fiche.services" :key="service.titre" class="m-0 flex min-h-14 items-center justify-between gap-4 border-b border-bordure py-3">
              <span class="min-w-0 text-encre">{{ service.titre }}</span>
              <span class="shrink-0 rounded-full bg-champ px-3 py-1 text-(length:--fs-14) font-medium text-encre">{{ libellePastillePrix(service) }}</span>
            </li>
          </ul>
          <div class="mt-6">
            <NuxtLink :to="href(fiche)" class="inline-flex min-h-(--cible-tactile) items-center gap-2 rounded-full bg-accent px-6 font-semibold text-sur-accent no-underline transition-colors after:absolute after:inset-0 after:content-[''] hover:bg-accent-texte">
              {{ TEXTES.voir }}
              <span class="sr-only"> : {{ fiche.nomAffiche }}</span>
              <UIcon name="i-ph-arrow-right" class="size-5" aria-hidden="true" />
            </NuxtLink>
          </div>
        </div>
      </article>

      <ul v-if="voisines.length > 0" class="m-0 mt-14 grid list-none gap-4 p-0 md:grid-cols-2 lg:mt-16">
        <li v-for="voisine in voisines" :key="voisine.username" class="relative m-0 flex items-center gap-4 rounded-(--rayon-carte) border border-bordure bg-fond p-3 md:gap-5 md:p-4">
          <div class="aspect-3/4 w-24 shrink-0 overflow-hidden rounded-(--rayon-interne) bg-accent-doux md:w-32">
            <ExplorerPortrait :vitrine="voisine" sizes="128px" />
          </div>
          <div class="min-w-0">
            <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-medium text-encre">
              {{ voisine.nomAffiche }}
            </p>
            <p class="m-0 mt-1 text-(length:--fs-14) text-texte-secondaire">
              {{ situation(voisine) }}
            </p>
            <NuxtLink :to="href(voisine)" class="mt-3 inline-flex min-h-(--cible-tactile) items-center gap-2 font-semibold text-accent-texte no-underline after:absolute after:inset-0 after:content-['']">
              {{ TEXTES.voir }}
              <span class="sr-only"> : {{ voisine.nomAffiche }}</span>
              <UIcon name="i-ph-arrow-right" class="size-4" aria-hidden="true" />
            </NuxtLink>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>
