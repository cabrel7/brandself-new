<script setup lang="ts">
import { entreesCategories, entreesLieux } from '~/utils/explorer-liste'

// Accueil d'Explorer : « De quoi avez-vous besoin ? ». Chaque rubrique n'apparaît que si elle a du contenu.
const TEXTES = {
  titre: 'De quoi avez-vous besoin ?',
  domaines: 'Parcourir par domaine',
  nouveautes: 'Nouvelles vitrines',
  lieux: 'Où trouver un professionnel',
  attente: 'Les premières vitrines arrivent bientôt.',
} as const

const { accueil, erreur } = await useExplorerAccueil()

// API en échec : la page reste utilisable (le champ de recherche marche) mais répond 503, jamais 200 : le microcache nginx
// ne garde que les réponses 200, donc cet état d'erreur n'est pas servi 10 s à tout le monde.
if (import.meta.server && erreur.value) {
  const evenement = useRequestEvent()
  if (evenement) setResponseStatus(evenement, 503)
}

const domaines = computed(() => entreesCategories(accueil.value?.domaines ?? []))
const lieux = computed(() => entreesLieux(accueil.value?.lieux ?? []))
const nouveautes = computed(() => accueil.value?.nouveautes ?? [])
const vide = computed(() => domaines.value.length === 0 && lieux.value.length === 0 && nouveautes.value.length === 0)

// Sans contenu, la page n'a rien à offrir à un moteur : elle reste hors de l'index.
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
  <div class="bg-fond text-encre">
    <MarketingEntete />
    <main id="haut" class="mx-auto flex w-full max-w-290 flex-col gap-12 px-4 py-8 md:px-6 md:py-12">
      <div class="flex max-w-2xl flex-col gap-6">
        <h1 class="m-0 text-balance font-(family-name:--font-titre) text-(length:--fs-32) leading-[1.1] font-medium md:text-(length:--fs-48)">
          {{ TEXTES.titre }}
        </h1>
        <ExplorerChampRecherche />
      </div>

      <ExplorerListeVitrines v-if="erreur" :vitrines="[]" erreur href-reessayer="/explorer" />
      <p v-else-if="vide" class="m-0 text-texte-secondaire">
        {{ TEXTES.attente }}
      </p>

      <section v-if="domaines.length > 0" class="flex flex-col gap-3" aria-labelledby="titre-domaines">
        <h2 id="titre-domaines" class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) font-medium">
          {{ TEXTES.domaines }}
        </h2>
        <ExplorerListeCategories :entrees="domaines" />
      </section>

      <section v-if="nouveautes.length > 0" class="flex flex-col gap-3" aria-labelledby="titre-nouveautes">
        <h2 id="titre-nouveautes" class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) font-medium">
          {{ TEXTES.nouveautes }}
        </h2>
        <ExplorerListeVitrines :vitrines="nouveautes" />
      </section>

      <section v-if="lieux.length > 0" class="flex flex-col gap-3" aria-labelledby="titre-lieux">
        <h2 id="titre-lieux" class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) font-medium">
          {{ TEXTES.lieux }}
        </h2>
        <ExplorerListeLieux :entrees="lieux" />
      </section>
    </main>
    <MarketingPied />
  </div>
</template>
