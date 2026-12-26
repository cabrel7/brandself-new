<script setup lang="ts">
import type { CarteServiceExplorerDTO, TrancheBudgetExplorerDTO } from '#shared/dto/explorer'
import { TRANCHES_BUDGET } from '~/utils/explorer-budget'
import type { CleTranche } from '~/utils/explorer-budget'
import { hrefServicesFiltres } from '~/utils/explorer-services'

// « Votre budget » : trois tranches en grand, et sous elles des services de la tranche choisie. Chaque tranche est un vrai lien vers la liste filtrée ;
// avec JavaScript, un simple clic la montre ici, sans quitter la page. Une tranche sans service n'est pas cliquable.
const props = defineProps<{
  tranches: readonly TrancheBudgetExplorerDTO[]
  /** Services de la première tranche non vide, déjà rendus par le serveur. */
  initiaux: readonly CarteServiceExplorerDTO[]
}>()

const TEXTES = {
  titre: 'Votre budget',
  aide: 'En francs CFA : le XAF et le XOF ont la même valeur.',
  aucun: 'aucun service',
  chargement: 'Chargement des services…',
  erreur: 'Ces services ne s’affichent pas.',
  reessayer: 'Réessayer',
} as const

const { tranche, services, enCours, erreur, choisir, reessayer } = useExplorerBudget(props.tranches, props.initiaux)

const nombreDe = (cle: CleTranche): number => props.tranches.find((t) => t.cle === cle)?.nombre ?? 0
const libelleNombre = (nombre: number): string => `${nombre} ${nombre > 1 ? 'services' : 'service'}`
const titreActif = computed(() => TRANCHES_BUDGET.find((t) => t.cle === tranche.value)?.titre.toLowerCase() ?? '')

function surClic(evenement: MouseEvent, cle: CleTranche): void {
  // Nouvel onglet, nouvelle fenêtre : le lien garde son comportement naturel.
  if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.button !== 0) return
  evenement.preventDefault()
  choisir(cle)
}
</script>

<template>
  <section class="bg-surface py-14 md:py-20" aria-labelledby="titre-budget">
    <div class="mx-auto w-full max-w-290 px-4 md:px-6">
      <h2 id="titre-budget" class="m-0 text-[clamp(1.75rem,4vw,3rem)] leading-[1.08] font-medium tracking-[-0.025em] text-encre">
        {{ TEXTES.titre }}
      </h2>
      <p class="m-0 mt-2 text-texte-secondaire">
        {{ TEXTES.aide }}
      </p>

      <nav :aria-label="TEXTES.titre" class="mt-6 md:mt-8">
        <ul class="m-0 grid list-none p-0 md:grid-cols-3 md:gap-6">
          <li v-for="t in TRANCHES_BUDGET" :key="t.cle" class="m-0">
            <a
              v-if="nombreDe(t.cle) > 0"
              :href="hrefServicesFiltres({ tranche: t.cle })"
              :aria-current="tranche === t.cle ? 'true' : undefined"
              class="flex min-h-20 items-baseline justify-between gap-4 border-b-4 py-4 text-encre no-underline transition-colors md:flex-col md:justify-end md:gap-1"
              :class="tranche === t.cle ? 'border-accent' : 'border-bordure hover:border-encre'"
              @click="surClic($event, t.cle)"
            >
              <span class="font-(family-name:--font-titre) text-[clamp(1.375rem,2.6vw,2rem)] leading-tight font-medium">{{ t.titre }}</span>
              <span class="text-(length:--fs-14) text-texte-secondaire">{{ libelleNombre(nombreDe(t.cle)) }}</span>
            </a>
            <span v-else role="link" aria-disabled="true" class="flex min-h-20 cursor-not-allowed items-baseline justify-between gap-4 border-b-4 border-dashed border-bordure py-4 text-texte-secondaire md:flex-col md:justify-end md:gap-1">
              <span class="font-(family-name:--font-titre) text-[clamp(1.375rem,2.6vw,2rem)] leading-tight font-medium">{{ t.titre }}</span>
              <span class="text-(length:--fs-14)">{{ TEXTES.aucun }}</span>
            </span>
          </li>
        </ul>
      </nav>

      <div v-if="tranche" class="mt-8 min-h-88 md:mt-10" :aria-busy="enCours">
        <p class="sr-only" aria-live="polite">
          {{ enCours ? TEXTES.chargement : `${libelleNombre(services.length)} : ${titreActif}` }}
        </p>
        <div v-if="erreur" role="alert" class="flex flex-wrap items-center gap-4">
          <span class="font-semibold text-erreur">{{ TEXTES.erreur }}</span>
          <BsButton variant="contour" @click="reessayer">
            {{ TEXTES.reessayer }}
          </BsButton>
        </div>
        <template v-else>
          <ul class="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-8 p-0 transition-opacity motion-reduce:transition-none md:gap-x-5 lg:grid-cols-4" :class="enCours ? 'opacity-40' : ''">
            <li v-for="(service, index) in services" :key="`${service.vitrine.username}-${service.slug}`" class="m-0" :class="index % 2 === 1 ? 'pt-8 lg:pt-14' : ''">
              <ExplorerServicesCarte :service="service" cadre="aspect-3/4" sizes="(min-width: 1024px) 25vw, 50vw" />
            </li>
          </ul>
          <NuxtLink :to="hrefServicesFiltres({ tranche })" class="mt-8 inline-flex min-h-(--cible-tactile) items-center gap-2 font-semibold text-accent-texte underline underline-offset-4">
            Voir les {{ libelleNombre(nombreDe(tranche)) }} : {{ titreActif }}
          </NuxtLink>
        </template>
      </div>
    </div>
  </section>
</template>
