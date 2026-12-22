<script setup lang="ts">
import { construireCartesBesoins } from '~/utils/explorer-besoins'
import { entreesLieux, paysPourRecherche } from '~/utils/explorer-liste'
import { ANCRE_BESOINS, CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'
import { hrefServices } from '~/utils/explorer-budget'

// Accueil d'Explorer : « Les bonnes personnes. Pour les bons projets. ». L'index des 13 besoins s'affiche toujours (taxonomie
// fixe) ; réalisations, villes et budgets n'apparaissent que s'il y a du contenu réel.
const TEXTES = {
  titre: 'Explorer : les bonnes personnes pour les bons projets',
  besoinsSurtitre: 'Treize domaines',
  besoins: 'Explorer par besoin',
  realisationsSurtitre: 'Le travail d’abord',
  realisations: 'Réalisations récentes',
  realisationsAide: 'Chaque image mène à la vitrine de la personne qui l’a réalisée.',
  tousPros: 'Tous les professionnels',
  villesSurtitre: 'Près de chez vous',
  villes: 'Villes à explorer',
  villesAide: 'Chaque ville a ses professionnels : faites défiler.',
  budgetSurtitre: 'Prix affichés',
  budget: 'Pour quel budget ?',
  budgetAide: 'Les professionnels annoncent un prix de départ. Vous savez à quoi vous attendre avant d’écrire.',
  tousServices: 'Tous les services',
} as const

const { accueil, erreur } = await useExplorerAccueil()
const budgets = await useExplorerServicesAccueil()

// API en échec : la page reste utilisable (le champ de recherche marche) mais répond 503, jamais 200 : le microcache nginx
// ne garde que les réponses 200, donc cet état d'erreur n'est pas servi 10 s à tout le monde.
if (import.meta.server && erreur.value) {
  const evenement = useRequestEvent()
  if (evenement) setResponseStatus(evenement, 503)
}

const cartes = computed(() => construireCartesBesoins(accueil.value?.domaines ?? []))
const lieux = computed(() => entreesLieux(accueil.value?.lieux ?? []))
const paysRecherche = computed(() => paysPourRecherche(accueil.value?.lieux ?? []))
const nouveautes = computed(() => accueil.value?.nouveautes ?? [])
const realisations = computed(() => accueil.value?.realisations ?? [])
const budgetVisible = computed(() => (budgets.value?.some(({ page }) => page.services.length > 0)) ?? false)
const vide = computed(() => (accueil.value?.domaines.length ?? 0) === 0 && lieux.value.length === 0 && nouveautes.value.length === 0)

// Sans contenu réel, la page n'a rien à offrir à un moteur : elle reste hors de l'index.
useSeoExplorer({
  type: 'accueil',
  libelle: TEXTES.titre,
  description: null,
  total: nouveautes.value.length,
  page: 1,
  indexable: !vide.value,
  vitrines: [],
  fil: null,
})

const classeLien = 'inline-flex min-h-(--cible-tactile) items-center gap-2 font-semibold text-accent-texte no-underline'
</script>

<template>
  <ExplorerCadre libre>
    <ExplorerHero :lieux="paysRecherche" />
    <ExplorerBandeauMetiers />

    <section :id="ANCRE_BESOINS" class="mx-auto w-full max-w-290 scroll-mt-20 px-4 py-14 md:px-6 md:py-24" aria-labelledby="titre-besoins">
      <ExplorerTitreRubrique id="titre-besoins" :surtitre="TEXTES.besoinsSurtitre" :titre="TEXTES.besoins" />
      <ExplorerIndexBesoins :cartes="cartes" />
    </section>

    <section v-if="realisations.length > 0" class="bg-surface py-14 md:py-24" aria-labelledby="titre-realisations">
      <div class="mx-auto w-full max-w-290 px-4 md:px-6">
        <ExplorerTitreRubrique id="titre-realisations" :surtitre="TEXTES.realisationsSurtitre" :titre="TEXTES.realisations" :aide="TEXTES.realisationsAide">
          <NuxtLink :to="CHEMIN_PROFESSIONNELS" :class="classeLien">
            {{ TEXTES.tousPros }}
            <UIcon name="i-ph-arrow-right" class="size-4" aria-hidden="true" />
          </NuxtLink>
        </ExplorerTitreRubrique>
        <ExplorerMosaiqueRealisations :realisations="realisations" />
      </div>
    </section>

    <section v-if="lieux.length > 0" class="bg-(--nuit) py-14 text-(--sur-nuit) md:py-24" aria-labelledby="titre-villes">
      <div class="mx-auto w-full max-w-290 px-4 md:px-6">
        <ExplorerTitreRubrique id="titre-villes" :surtitre="TEXTES.villesSurtitre" :titre="TEXTES.villes" :aide="TEXTES.villesAide" sur-nuit />
        <ExplorerVillesAExplorer :lieux="accueil?.lieux ?? []" />
      </div>
    </section>

    <section v-if="budgetVisible && budgets" class="mx-auto w-full max-w-290 px-4 py-14 md:px-6 md:py-24" aria-labelledby="titre-budget">
      <ExplorerTitreRubrique id="titre-budget" :surtitre="TEXTES.budgetSurtitre" :titre="TEXTES.budget" :aide="TEXTES.budgetAide">
        <NuxtLink :to="hrefServices()" :class="classeLien">
          {{ TEXTES.tousServices }}
          <UIcon name="i-ph-arrow-right" class="size-4" aria-hidden="true" />
        </NuxtLink>
      </ExplorerTitreRubrique>
      <ExplorerBudgetAccueil :tranches="budgets" />
    </section>

    <div class="mx-auto w-full max-w-290 px-4 pb-14 md:px-6 md:pb-24">
      <ExplorerAppelCreer />
    </div>
  </ExplorerCadre>
</template>
