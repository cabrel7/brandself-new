<script setup lang="ts">
import { construirePaginationExplorer, entreesCategories, hrefRecherche } from '~/utils/explorer-liste'
import { libelleNombreProfessionnels } from '~/utils/explorer-seo'

// Résultats de recherche : toujours `noindex, follow` (une recherche n'est pas une page à référencer).
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Rechercher un professionnel',
  titreResultats: 'Résultats pour',
  consigne: 'Écrivez au moins deux caractères : un métier, un service, un nom ou une ville.',
  aucun: 'Aucune vitrine ne correspond pour le moment. Essayez d’autres mots ou parcourez les domaines.',
  categories: 'Domaines proches',
} as const

const route = useRoute()
const q = termeRechercheExplorer(route.query.q)
const categorie = filtreSlug(route.query.categorie)
const pays = filtreSlug(route.query.pays)
const ville = filtreSlug(route.query.ville)
const page = pageDepuisQuery(route.query.page) ?? 1

const { resultats, actif, vide, erreur } = await useExplorerRecherche({ q, categorie, pays, ville, page })

const filtres = { q, categorie, pays, ville }
const liste = computed(() => (vide ? [] : resultats.value?.resultats ?? []))
const total = computed(() => (vide ? 0 : resultats.value?.total ?? 0))
const pagination = computed(() =>
  resultats.value
    ? construirePaginationExplorer({ chemin: '/explorer/recherche', params: filtres, page: resultats.value.page, pages: resultats.value.pages })
    : null,
)
const suggestions = computed(() => entreesCategories(resultats.value?.categories ?? []))
const titre = computed(() => (actif ? `${TEXTES.titreResultats} « ${q} »` : TEXTES.titre))
const messageVide = computed(() => (actif ? TEXTES.aucun : TEXTES.consigne))

useSeoExplorer({
  type: 'recherche',
  libelle: actif ? q : TEXTES.titre,
  description: null,
  total: total.value,
  page,
  indexable: false,
  vitrines: [],
  fil: null,
})
</script>

<template>
  <div class="bg-fond text-encre">
    <MarketingEntete />
    <main id="haut" class="mx-auto flex w-full max-w-290 flex-col gap-8 px-4 py-8 md:px-6 md:py-12">
      <div class="flex max-w-2xl flex-col gap-6">
        <h1 class="m-0 text-balance font-(family-name:--font-titre) text-(length:--fs-32) leading-[1.1] font-medium md:text-(length:--fs-48)">
          {{ titre }}
        </h1>
        <ExplorerChampRecherche :valeur="q" :categorie="categorie" :pays="pays" :ville="ville" />
      </div>

      <p v-if="actif && !erreur && total > 0" class="m-0 text-(length:--fs-14) font-semibold text-accent-texte">
        {{ libelleNombreProfessionnels(total) }}
      </p>

      <section v-if="suggestions.length > 0" class="flex flex-col gap-3" aria-labelledby="titre-suggestions">
        <h2 id="titre-suggestions" class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) font-medium">
          {{ TEXTES.categories }}
        </h2>
        <ExplorerListeCategories :entrees="suggestions" />
      </section>

      <ExplorerListeVitrines
        :vitrines="liste"
        :pagination="pagination"
        :erreur="erreur"
        :href-reessayer="hrefRecherche({ q, categorie, pays, ville }, page)"
        :message-vide="messageVide"
      />
    </main>
    <MarketingPied />
  </div>
</template>
