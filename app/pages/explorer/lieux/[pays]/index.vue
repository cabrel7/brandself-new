<script setup lang="ts">
import { cheminLieu } from '#shared/explorer'
import { construirePaginationExplorer, entreesVilles } from '~/utils/explorer-liste'
import { construireFilExplorer } from '~/utils/explorer-seo'

// Page d'un pays : les professionnels présents et les villes. Rendu serveur, lecture seule.
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = { enfants: 'Villes' } as const

const route = useRoute()
const pays = String(route.params.pays).toLowerCase()
const chemin = cheminLieu(pays)
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const donnees = await useExplorerListe(`explorer-lieu-${pays}`, `/api/explorer/lieux/${encodeURIComponent(pays)}`, page)
const fil = construireFilExplorer({ type: 'pays', fil: donnees.value.fil, titre: donnees.value.titre, chemin })
const pagination = construirePaginationExplorer({ chemin, page: donnees.value.page, pages: donnees.value.pages })

useSeoExplorer({
  type: 'pays',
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
      <ExplorerPageListe
        :donnees="donnees"
        :fil="fil"
        :enfants="entreesVilles(pays, donnees.enfants)"
        :titre-enfants="TEXTES.enfants"
        :pagination="pagination"
      />
    </main>
    <MarketingPied />
  </div>
</template>
