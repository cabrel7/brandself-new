<script setup lang="ts">
import { entreesLieux, paysPourRecherche } from '~/utils/explorer-liste'
import { CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'

// Accueil d'Explorer, le hub : « Les bonnes personnes. Pour les bons projets. ». Chaque rangée n'est rendue que si l'API lui
// donne du contenu (jamais de rangée vide) ; le hero et la recherche, eux, sont toujours là.
const TEXTES = {
  titre: 'Explorer : les bonnes personnes pour les bons projets',
  realisations: 'Le travail d’abord',
  realisationsAide: 'Des réalisations récentes. Chaque image mène à la vitrine de la personne qui l’a faite.',
  toutesVitrines: 'Tous les professionnels',
} as const

const { accueil, erreur } = await useExplorerAccueil()

// API en échec : la page reste utilisable (le champ de recherche marche) mais répond 503, jamais 200 : le microcache nginx
// ne garde que les réponses 200, donc cet état d'erreur n'est pas servi 10 s à tout le monde.
if (import.meta.server && erreur.value) {
  const evenement = useRequestEvent()
  if (evenement) setResponseStatus(evenement, 503)
}

const lieux = computed(() => entreesLieux(accueil.value?.lieux ?? []))
const paysRecherche = computed(() => paysPourRecherche(accueil.value?.lieux ?? []))
const nouveautes = computed(() => accueil.value?.nouveautes ?? [])
const domaines = computed(() => accueil.value?.domaines ?? [])
const besoins = computed(() => accueil.value?.besoins ?? [])
const aLaUne = computed(() => accueil.value?.aLaUne ?? null)
const voisines = computed(() => accueil.value?.voisines ?? [])
const realisations = computed(() => accueil.value?.realisations ?? [])
const services = computed(() => accueil.value?.services ?? [])
const selections = computed(() => accueil.value?.selections ?? [])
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
</script>

<template>
  <ExplorerCadre libre>
    <ExplorerHero :lieux="paysRecherche" />

    <ExplorerRailBesoins v-if="besoins.length > 0" :besoins="besoins" />

    <ExplorerALaUne v-if="aLaUne" :fiche="aLaUne" :voisines="voisines" />

    <section v-if="realisations.length > 0" class="mx-auto w-full max-w-290 px-4 py-14 md:px-6 md:py-20" aria-labelledby="titre-realisations">
      <ExplorerTitreRubrique id="titre-realisations" :titre="TEXTES.realisations" :aide="TEXTES.realisationsAide">
        <NuxtLink :to="CHEMIN_PROFESSIONNELS" class="inline-flex min-h-(--cible-tactile) items-center gap-2 font-semibold text-accent-texte no-underline">
          {{ TEXTES.toutesVitrines }}
          <UIcon name="i-ph-arrow-right" class="size-4" aria-hidden="true" />
        </NuxtLink>
      </ExplorerTitreRubrique>
      <ExplorerMurRealisations :realisations="realisations" />
    </section>

    <ExplorerRailServices v-if="services.length > 0" :services="services" />

    <ExplorerBandeSelections v-if="selections.length > 0" :selections="selections" />

    <ExplorerListeDomaines v-if="domaines.length > 0" :domaines="domaines" />

    <ExplorerVillesAExplorer v-if="lieux.length > 0" :lieux="accueil?.lieux ?? []" />

    <ExplorerAppelCreer />
  </ExplorerCadre>
</template>
