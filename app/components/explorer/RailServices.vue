<script setup lang="ts">
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { CHEMIN_SERVICES } from '~/utils/explorer-nav'

// Services récents : photos de même hauteur, portrait et paysage en alternance, le prix et la personne dessous. Sans photo, le titre se lit en grand
// (ExplorerServicesCarte). Une carte = un lien natif vers le service sur la vitrine de son auteur.
defineProps<{ services: readonly CarteServiceExplorerDTO[] }>()

const TEXTES = { titre: 'Des services, avec leur prix', label: 'Services, défilement horizontal', tous: 'Tous les services' } as const
const LARGEURS = ['w-56 md:w-60', 'w-72 md:w-96', 'w-60 md:w-72'] as const
</script>

<template>
  <ExplorerRail id="titre-services" :titre="TEXTES.titre" :label="TEXTES.label">
    <template #lien>
      <NuxtLink :to="CHEMIN_SERVICES" class="inline-flex min-h-(--cible-tactile) items-center font-semibold text-accent-texte underline underline-offset-4">
        {{ TEXTES.tous }}
      </NuxtLink>
    </template>
    <li v-for="(service, index) in services" :key="`${service.vitrine.username}-${service.slug}`" class="m-0 shrink-0 snap-start" :class="LARGEURS[index % LARGEURS.length]">
      <ExplorerServicesCarte :service="service" cadre="h-64 md:h-72" sizes="(min-width: 768px) 384px, 288px" />
    </li>
  </ExplorerRail>
</template>
