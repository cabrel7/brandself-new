<script setup lang="ts">
import { ACCUEIL_VISAGES_MAX } from '#shared/dto/explorer'
import { recherchesFrequentes, rangeesAccueil } from '~/utils/explorer-accueil'
import { paysPourRecherche } from '~/utils/explorer-liste'
import { CHEMIN_REALISATIONS } from '~/utils/explorer-nav'

// Accueil d'Explorer, le hub : « Les bonnes personnes. Pour les bons projets. ». Une rangée n'est rendue que si l'API lui donne
// assez de contenu (seuils dans `rangeesAccueil` : jamais une rangée à moitié vide) ; le hero, « À la une », les domaines et
// l'appel aux professionnels gardent leurs propres règles. L'API ne montre une vitrine qu'une fois dans les rangées, dans l'ORDRE de cette page : le changer ici
// demande de le changer là-bas (`AccueilExplorerDTO`).
const TEXTES = {
  titre: 'Explorer : les bonnes personnes pour les bons projets',
  realisations: 'Le travail d’abord',
  realisationsAide: 'Chaque image mène à la vitrine de la personne qui l’a faite.',
  toutesRealisations: 'Toutes les réalisations',
} as const

const { accueil, erreur } = await useExplorerAccueil()

// API en échec : la page reste utilisable (le champ de recherche marche) mais répond 503, jamais 200 : le microcache nginx
// ne garde que les réponses 200, donc cet état d'erreur n'est pas servi 10 s à tout le monde.
if (import.meta.server && erreur.value) {
  const evenement = useRequestEvent()
  if (evenement) setResponseStatus(evenement, 503)
}


const lieux = computed(() => accueil.value?.lieux ?? [])
const paysRecherche = computed(() => paysPourRecherche(lieux.value))
const nouveautes = computed(() => accueil.value?.nouveautes ?? [])
const visages = computed(() => nouveautes.value.slice(0, ACCUEIL_VISAGES_MAX))
const frequentes = computed(() => recherchesFrequentes(nouveautes.value, lieux.value))
const domaines = computed(() => accueil.value?.domaines ?? [])
const besoins = computed(() => accueil.value?.besoins ?? [])
const aLaUne = computed(() => accueil.value?.aLaUne ?? null)
const voisines = computed(() => accueil.value?.voisines ?? [])
const realisations = computed(() => accueil.value?.realisations ?? [])
const services = computed(() => accueil.value?.services ?? [])
const selections = computed(() => accueil.value?.selections ?? [])
/** Vitrine montrée en exemple dans l'appel aux professionnels, juste sous les villes : la photo des villes vient donc de quelqu'un d'autre. */
const exemple = computed(() => voisines.value[0] ?? aLaUne.value)
const realisationsDesVilles = computed(() => realisations.value.filter(({ vitrine }) => vitrine.username !== exemple.value?.username))
const rangees = computed(() => rangeesAccueil({
  besoins: besoins.value.length,
  realisations: realisations.value.length,
  services: services.value.length,
  lieux: lieux.value.length,
  selections: selections.value.length,
}))
// Les domaines et les lieux sont toujours listés (même à 0 vitrine) : seule une vraie vitrine fait un contenu.
const vide = computed(() => nouveautes.value.length === 0)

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
    <ExplorerHero :lieux="paysRecherche" :frequentes="frequentes" :visages="visages" />

    <ExplorerRailBesoins v-if="rangees.besoins" :besoins="besoins" />

    <ExplorerALaUne v-if="aLaUne" :fiche="aLaUne" :voisines="voisines" />

    <section v-if="rangees.realisations" class="mx-auto w-full max-w-290 px-4 py-14 md:px-6 md:py-20" aria-labelledby="titre-realisations">
      <ExplorerTitreRubrique id="titre-realisations" :titre="TEXTES.realisations" :aide="TEXTES.realisationsAide">
        <NuxtLink :to="CHEMIN_REALISATIONS" class="inline-flex min-h-(--cible-tactile) items-center font-semibold text-accent-texte underline underline-offset-4">
          {{ TEXTES.toutesRealisations }}
        </NuxtLink>
      </ExplorerTitreRubrique>
      <ExplorerMurRealisations :realisations="realisations" />
    </section>

    <ExplorerRailServices v-if="rangees.services" :services="services" />

    <ExplorerBandeSelections v-if="rangees.selections" :selections="selections" />

    <ExplorerListeDomaines v-if="domaines.length > 0" :domaines="domaines" />

    <ExplorerVillesAExplorer v-if="rangees.villes" :lieux="lieux" :realisations="realisationsDesVilles" />

    <ExplorerAppelCreer :fiche="exemple" />
  </ExplorerCadre>
</template>
