<script setup lang="ts">
import type { TrancheBudgetExplorerDTO } from '#shared/dto/explorer'
import { TRANCHES_BUDGET } from '~/utils/explorer-budget'
import type { CleTranche } from '~/utils/explorer-budget'
import { libelleNombreServices } from '~/utils/explorer-seo'
import { hrefServicesFiltres } from '~/utils/explorer-services'

// « Votre budget » : trois tranches en grand, chacune un lien vers ses services. Une tranche sans service n'est pas cliquable.
const props = defineProps<{ tranches: readonly TrancheBudgetExplorerDTO[] }>()

const TEXTES = { titre: 'Votre budget', aide: 'En francs CFA : le XAF et le XOF ont la même valeur.', aucun: 'aucun service' } as const
const classeTranche = 'flex min-h-20 items-baseline justify-between gap-4 border-b-4 py-4 md:min-h-32 md:flex-col md:justify-end md:gap-1'
const classeTitre = 'font-(family-name:--font-titre) text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-medium'

const nombreDe = (cle: CleTranche): number => props.tranches.find((t) => t.cle === cle)?.nombre ?? 0
</script>

<template>
  <section class="bg-surface py-12 md:py-16" aria-labelledby="titre-budget">
    <div class="mx-auto w-full max-w-290 px-4 md:px-6">
      <h2 id="titre-budget" class="m-0 text-[clamp(1.75rem,4vw,3rem)] leading-[1.08] font-medium tracking-[-0.025em] text-encre">
        {{ TEXTES.titre }}
      </h2>
      <p class="m-0 mt-2 text-texte-secondaire">
        {{ TEXTES.aide }}
      </p>
      <nav :aria-label="TEXTES.titre" class="mt-4">
        <ul class="m-0 grid list-none p-0 md:grid-cols-3 md:gap-6">
          <li v-for="t in TRANCHES_BUDGET" :key="t.cle" class="m-0">
            <NuxtLink v-if="nombreDe(t.cle) > 0" :to="hrefServicesFiltres({ tranche: t.cle })" aria-current-value="false" class="border-encre text-encre no-underline transition-colors hover:border-accent" :class="classeTranche">
              <span :class="classeTitre">{{ t.titre }}</span>
              <span class="text-(length:--fs-14) text-texte-secondaire">{{ libelleNombreServices(nombreDe(t.cle)) }}</span>
            </NuxtLink>
            <span v-else role="link" aria-disabled="true" class="cursor-not-allowed border-dashed border-bordure text-texte-secondaire" :class="classeTranche">
              <span :class="classeTitre">{{ t.titre }}</span>
              <span class="text-(length:--fs-14)">{{ TEXTES.aucun }}</span>
            </span>
          </li>
        </ul>
      </nav>
    </div>
  </section>
</template>
