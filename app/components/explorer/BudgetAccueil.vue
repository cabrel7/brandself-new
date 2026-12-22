<script setup lang="ts">
import type { PageServicesExplorerDTO } from '#shared/dto/explorer'
import type { CleTranche } from '~/utils/explorer-budget'
import { TRANCHES_BUDGET, hrefServices, prixAffiche } from '~/utils/explorer-budget'

// « Pour quel budget ? » : trois colonnes (une par tranche), quelques services chacune. Les prix sont ceux que chaque
// professionnel affiche sur sa vitrine (jamais de calcul ici).
const props = defineProps<{ tranches: ReadonlyArray<{ tranche: CleTranche, page: PageServicesExplorerDTO }> }>()

const TEXTES = { tout: 'Voir les services de cette tranche', devise: 'à partir de' } as const
const PAR_TRANCHE = 2

const colonnes = computed(() => TRANCHES_BUDGET.map((t) => ({
  ...t,
  services: (props.tranches.find((x) => x.tranche === t.cle)?.page.services ?? []).slice(0, PAR_TRANCHE),
})))
</script>

<template>
  <div class="grid border-t border-bordure md:grid-cols-3 md:divide-x md:divide-bordure">
    <div v-for="colonne in colonnes" :key="colonne.cle" class="flex flex-col gap-4 border-b border-bordure py-6 md:px-6 md:first:pl-0 md:last:pr-0">
      <div>
        <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-medium">
          {{ colonne.titre }}
        </p>
        <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
          {{ colonne.detail }}
        </p>
      </div>
      <ul v-if="colonne.services.length > 0" class="m-0 flex list-none flex-col gap-3 p-0">
        <li v-for="service in colonne.services" :key="`${service.vitrine.username}-${service.slug}`" class="m-0 flex items-start justify-between gap-3">
          <a :href="`/${service.vitrine.username}`" class="min-w-0 text-encre no-underline hover:text-accent-texte">
            <span class="block font-semibold">{{ service.titre }}</span>
            <span class="block text-(length:--fs-14) text-texte-secondaire">{{ service.vitrine.nomAffiche }}{{ service.vitrine.ville ? ` · ${service.vitrine.ville}` : '' }}</span>
          </a>
          <span v-if="prixAffiche(service)" class="shrink-0 text-right">
            <span class="block font-(family-name:--font-titre) text-(length:--fs-24) leading-none font-medium">{{ prixAffiche(service)?.nombre }}</span>
            <span class="block text-(length:--fs-12) text-texte-secondaire">{{ prixAffiche(service)?.devise }}</span>
          </span>
        </li>
      </ul>
      <NuxtLink :to="hrefServices(colonne.cle)" class="mt-auto inline-flex min-h-(--cible-tactile) items-center gap-2 font-semibold text-accent-texte">
        {{ TEXTES.tout }}
        <UIcon name="i-ph-arrow-right" class="size-4" aria-hidden="true" />
      </NuxtLink>
    </div>
  </div>
</template>
