<script setup lang="ts">
import { entreesCategories, hrefPageExplorer, hrefRecherche } from '~/utils/explorer-liste'
import { libelleNombreProfessionnels } from '~/utils/explorer-seo'
import { EXPLORER_CHEMIN } from '#shared/explorer'

// Résultats de recherche : toujours `noindex, follow` (une recherche n'est pas une page à référencer).
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Rechercher un professionnel',
  titreResultats: 'Résultats pour',
  consigne: 'Écrivez au moins deux caractères : un métier, un service, un nom ou une ville.',
  aucun: 'Aucune vitrine ne correspond pour le moment. Essayez d’autres mots ou parcourez les domaines.',
  categories: 'Domaines proches',
  titreAucun: 'Aucun professionnel trouvé',
  titreConsigne: 'Que cherchez-vous ?',
  chapo: 'Un métier, un service, un nom ou une ville : décrivez ce dont vous avez besoin.',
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
const defilement = useDefilementInfini({
  initial: { items: liste.value, page: resultats.value?.page ?? page, pages: resultats.value?.pages ?? 1, total: total.value },
  cle: (vitrine) => vitrine.username,
  charger: async (numero, signal) => {
    const suite = await chargerPageRecherche(filtres, numero, signal)
    return { items: suite.resultats, page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const hrefSuivant = resultats.value && resultats.value.page < resultats.value.pages
  ? hrefPageExplorer(`${EXPLORER_CHEMIN}/recherche`, filtres, resultats.value.page + 1)
  : null
const suggestions = computed(() => entreesCategories(resultats.value?.categories ?? []))
const titre = computed(() => (actif ? `${TEXTES.titreResultats} « ${q} »` : TEXTES.titre))
const titreVide = computed(() => (actif ? TEXTES.titreAucun : TEXTES.titreConsigne))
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
  <ExplorerCadre libre>
    <div class="mx-auto w-full max-w-290 px-4 pt-6 pb-10 md:px-6 md:pt-10 md:pb-14">
      <ExplorerTetePage :titre="titre" :chapo="TEXTES.chapo">
        <ExplorerChampRecherche :valeur="q" :categorie="categorie" :pays="pays" :ville="ville" />
        <p v-if="actif && !erreur && total > 0" class="m-0 text-(length:--fs-14) font-semibold text-accent-texte">
          {{ libelleNombreProfessionnels(total) }}
        </p>
      </ExplorerTetePage>

      <section v-if="suggestions.length > 0" class="mb-10 border-t border-bordure pt-8" aria-labelledby="titre-suggestions">
        <h2 id="titre-suggestions" class="m-0 mb-4 font-(family-name:--font-texte) text-(length:--fs-12) font-bold tracking-[0.1em] text-accent-texte uppercase">
          {{ TEXTES.categories }}
        </h2>
        <ExplorerListeCategories :entrees="suggestions" />
      </section>

      <ExplorerListeVitrines
        :vitrines="defilement.items"
        mise="cartes"
        :defilement="defilement"
        :href-suivant="hrefSuivant"
        :erreur="erreur"
        :href-reessayer="hrefRecherche({ q, categorie, pays, ville }, page)"
        :titre-vide="titreVide"
        :appel="actif"
        :message-vide="messageVide"
      />
    </div>
  </ExplorerCadre>
</template>
