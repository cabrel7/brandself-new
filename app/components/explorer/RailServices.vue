<script setup lang="ts">
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { serviceDetailHref } from '#shared/services'
import { CHEMIN_SERVICES } from '~/utils/explorer-nav'
import { libellePastillePrix, teinteService } from '~/utils/explorer-accueil'

// Carrousel de services : carte à image, prix en petite pastille posée sur la photo, titre, puis le professionnel et sa ville.
// Sans image propre, le service prend un fond de couleur de la palette (en rotation, deux voisines jamais pareilles) avec son titre en grand.
// Une carte = un lien natif (titre étiré) vers le service sur la vitrine de son auteur.
defineProps<{ services: readonly CarteServiceExplorerDTO[] }>()

const TEXTES = {
  titre: 'Services',
  aide: 'Ce que les professionnels proposent, avec leurs conditions.',
  label: 'Services, défilement horizontal',
  tous: 'Tous les services',
} as const

const auteur = (service: CarteServiceExplorerDTO): string => [service.vitrine.nomAffiche, service.vitrine.ville].filter(Boolean).join(' · ')
</script>

<template>
  <ExplorerRail id="titre-services" :titre="TEXTES.titre" :aide="TEXTES.aide" :label="TEXTES.label">
    <template #lien>
      <NuxtLink :to="CHEMIN_SERVICES" class="inline-flex min-h-(--cible-tactile) items-center gap-2 font-semibold text-accent-texte no-underline">
        {{ TEXTES.tous }}
        <UIcon name="i-ph-arrow-right" class="size-4" aria-hidden="true" />
      </NuxtLink>
    </template>
    <li v-for="(service, index) in services" :key="`${service.vitrine.username}-${service.slug}`" class="m-0 w-64 shrink-0 snap-start md:w-72">
      <article class="group relative flex h-full flex-col overflow-hidden rounded-(--rayon-carte) border border-bordure bg-champ">
        <div v-if="service.image" class="relative aspect-4/3 overflow-hidden bg-accent-doux">
          <ExplorerImage :media="service.image" sizes="288px" class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
          <span class="absolute bottom-3 left-3 rounded-full bg-champ px-3 py-1 text-(length:--fs-14) font-semibold text-encre">{{ libellePastillePrix(service) }}</span>
        </div>
        <div v-else :data-teinte="teinteService(index)" class="relative flex aspect-4/3 flex-col justify-between overflow-hidden bg-(--teinte-fond) p-4 text-encre">
          <UIcon name="i-ph-briefcase" class="size-7 text-(--teinte-fort)" aria-hidden="true" />
          <h3 class="m-0 line-clamp-3 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-medium text-balance">
            <NuxtLink :to="serviceDetailHref(service.vitrine.username, service.slug)" data-focus="interne" class="text-encre no-underline after:absolute after:inset-0 after:content-['']">
              {{ service.titre }}
            </NuxtLink>
          </h3>
          <span class="w-fit rounded-full bg-champ px-3 py-1 text-(length:--fs-14) font-semibold text-encre">{{ libellePastillePrix(service) }}</span>
        </div>
        <div class="flex flex-1 flex-col gap-1 p-4">
          <h3 v-if="service.image" class="m-0 text-(length:--fs-16) font-semibold text-encre">
            <NuxtLink :to="serviceDetailHref(service.vitrine.username, service.slug)" data-focus="interne" class="text-encre no-underline after:absolute after:inset-0 after:content-['']">
              {{ service.titre }}
            </NuxtLink>
          </h3>
          <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
            {{ auteur(service) }}
          </p>
        </div>
      </article>
    </li>
  </ExplorerRail>
</template>
