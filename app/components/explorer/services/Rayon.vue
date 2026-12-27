<script setup lang="ts">
import type { RayonServicesExplorerDTO } from '#shared/dto/explorer'
import { libelleNombreServices } from '~/utils/explorer-seo'
import type { FormeRayon } from '~/utils/explorer-services'
import { hrefServicesFiltres } from '~/utils/explorer-services'

// Un domaine et quelques-uns de ses services. Trois mises en page : `diptyque` (une grande photo, les autres en regard), `pellicule` (photos de même
// hauteur et de largeurs inégales, qui défilent sur mobile), `affiche` (bande sombre, un portrait haut et des titres en grand).
const props = defineProps<{ rayon: RayonServicesExplorerDTO, forme: FormeRayon }>()

const PELLICULE_MAX = 3
/** Largeurs inégales de la pellicule (colonnes sur 12), hauteur commune. */
const LARGEURS = ['lg:col-span-5', 'lg:col-span-3', 'lg:col-span-4'] as const

const id = computed(() => `rayon-${props.rayon.slug}`)
const nombre = computed(() => libelleNombreServices(props.rayon.nombre))
const href = computed(() => hrefServicesFiltres({ domaine: props.rayon.slug }))
const premier = computed(() => props.rayon.services[0])
const suite = computed(() => props.rayon.services.slice(1))
const pellicule = computed(() => props.rayon.services.slice(0, PELLICULE_MAX))
const reste = computed(() => props.rayon.services.slice(PELLICULE_MAX))
const sombre = computed(() => props.forme === 'affiche')
const inverse = computed(() => props.forme === 'diptyque-inverse')
</script>

<template>
  <section :aria-labelledby="id" :class="sombre ? 'bg-(--nuit) py-14 [--focus-couleur:var(--accent-doux)] md:py-20' : 'py-10 md:py-14'">
    <div class="mx-auto w-full max-w-290 px-4 md:px-6">
      <div class="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 md:mb-8">
        <h2 :id="id" class="m-0 text-[clamp(1.75rem,4vw,3rem)] leading-[1.08] font-medium tracking-[-0.025em] text-balance" :class="sombre ? 'text-(--sur-nuit)' : 'text-encre'">
          {{ rayon.libelle }}
        </h2>
        <NuxtLink :to="href" aria-current-value="false" class="inline-flex min-h-(--cible-tactile) items-center font-semibold underline underline-offset-4" :class="sombre ? 'text-(--sur-nuit)' : 'text-accent-texte'">
          {{ nombre }}<span class="sr-only"> : {{ rayon.libelle }}</span>
        </NuxtLink>
      </div>

      <div v-if="forme === 'pellicule'">
        <ul class="m-0 flex snap-x list-none gap-4 overflow-x-auto p-0 pb-2 [scrollbar-width:none] max-lg:-mx-4 max-lg:px-4 lg:grid lg:grid-cols-12 lg:gap-5 lg:overflow-visible lg:pb-0 [&::-webkit-scrollbar]:hidden">
          <li v-for="(service, index) in pellicule" :key="`${service.vitrine.username}-${service.slug}`" class="m-0 w-[72vw] shrink-0 snap-center max-lg:max-w-88 lg:w-auto" :class="LARGEURS[index % LARGEURS.length]">
            <ExplorerServicesCarte :service="service" cadre="h-64 lg:h-88" />
          </li>
        </ul>
        <ul v-if="reste.length > 0" class="m-0 mt-10 grid list-none gap-x-5 gap-y-8 p-0 md:grid-cols-2">
          <li v-for="service in reste" :key="`${service.vitrine.username}-${service.slug}`" class="m-0">
            <ExplorerServicesCarte :service="service" forme="texte" />
          </li>
        </ul>
      </div>

      <div v-else-if="sombre && premier" class="grid gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <ExplorerServicesCarte :service="premier" cadre="aspect-4/5" grande sombre />
        <ul class="m-0 flex list-none flex-col gap-8 p-0 md:justify-center md:gap-10">
          <li v-for="service in suite" :key="`${service.vitrine.username}-${service.slug}`" class="m-0">
            <ExplorerServicesCarte :service="service" forme="texte" grande sombre />
          </li>
        </ul>
      </div>

      <div v-else-if="premier" class="grid gap-10 lg:gap-12" :class="inverse ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]'">
        <ExplorerServicesCarte :service="premier" cadre="aspect-3/2" grande :class="inverse ? 'lg:order-2' : ''" sizes="(min-width: 1024px) 58vw, 100vw" />
        <ul v-if="suite.length > 0" class="m-0 flex list-none flex-col gap-7 p-0">
          <li v-for="service in suite" :key="`${service.vitrine.username}-${service.slug}`" class="m-0">
            <ExplorerServicesCarte :service="service" forme="ligne" />
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
