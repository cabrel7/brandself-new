<script setup lang="ts">
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { grouperServices } from '~/utils/explorer-budget'

// Tout le catalogue, du moins cher au plus cher : un chapitre par tranche de prix (titre qui reste à gauche pendant la lecture), petites entrées
// illustrées sur deux colonnes, et une grande photo qui ouvre chaque chapitre puis revient régulièrement.
const props = defineProps<{ services: readonly CarteServiceExplorerDTO[] }>()

const PAS_GRANDE = 9
const groupes = computed(() => grouperServices(props.services))
const estGrande = (service: CarteServiceExplorerDTO, index: number): boolean => index % PAS_GRANDE === 0 && service.image !== null
</script>

<template>
  <div>
    <section v-for="(groupe, index) in groupes" :key="`${groupe.cle}-${index}`" class="grid gap-6 border-t border-encre pt-6 pb-14 lg:grid-cols-[minmax(0,3fr)_minmax(0,9fr)] lg:gap-10" :aria-labelledby="`tranche-${index}`">
      <h3 :id="`tranche-${index}`" class="m-0 text-(length:--fs-24) leading-tight font-medium text-balance text-encre lg:sticky lg:top-24 lg:self-start lg:text-(length:--fs-32)">
        {{ groupe.titre }}
      </h3>
      <ul class="m-0 grid list-none gap-x-8 gap-y-8 p-0 md:grid-cols-2">
        <li v-for="(service, rang) in groupe.services" :key="`${service.vitrine.username}-${service.slug}`" class="m-0" :class="estGrande(service, rang) ? 'md:col-span-2' : ''">
          <ExplorerServicesCarte v-if="estGrande(service, rang)" niveau="h4" :service="service" cadre="aspect-3/2 md:aspect-21/9" grande sizes="(min-width: 1024px) 70vw, 100vw" />
          <ExplorerServicesCarte v-else niveau="h4" :service="service" forme="ligne" />
        </li>
      </ul>
    </section>
  </div>
</template>
