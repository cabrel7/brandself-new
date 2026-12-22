<script setup lang="ts">
import { cheminLieu } from '#shared/explorer'
import { construirePaginationExplorer } from '~/utils/explorer-liste'
import { construireFilExplorer } from '~/utils/explorer-seo'

// Page d'une ville : les professionnels qui y sont. Rendu serveur, lecture seule.
definePageMeta({ key: (route) => route.fullPath })

const route = useRoute()
const pays = String(route.params.pays).toLowerCase()
const ville = String(route.params.ville)
const chemin = cheminLieu(pays, ville)
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const donnees = await useExplorerListe(
  `explorer-lieu-${pays}-${ville}`,
  `/api/explorer/lieux/${encodeURIComponent(pays)}/${encodeURIComponent(ville)}`,
  page,
)
const fil = construireFilExplorer({ type: 'ville', fil: donnees.value.fil, titre: donnees.value.titre, chemin })
const pagination = construirePaginationExplorer({ chemin, page: donnees.value.page, pages: donnees.value.pages })

useSeoExplorer({
  type: 'ville',
  libelle: donnees.value.titre,
  pays,
  description: donnees.value.description,
  total: donnees.value.total,
  page: donnees.value.page,
  indexable: donnees.value.indexable,
  vitrines: donnees.value.vitrines,
  fil,
})
</script>

<template>
  <div class="bg-fond text-encre">
    <MarketingEntete />
    <main id="haut" class="mx-auto w-full max-w-290 px-4 py-8 md:px-6 md:py-12">
      <ExplorerPageListe :donnees="donnees" :fil="fil" :enfants="[]" titre-enfants="" :pagination="pagination" />
    </main>
    <MarketingPied />
  </div>
</template>
