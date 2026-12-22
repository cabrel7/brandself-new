<script setup lang="ts">
import { cheminCategorie } from '#shared/explorer'
import { construirePaginationExplorer, entreesCategories } from '~/utils/explorer-liste'
import { construireFilExplorer } from '~/utils/explorer-seo'

// Page d'une catégorie (domaine, catégorie ou métier) : rendu serveur, lecture seule.
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = { enfants: 'Parcourir plus précisément' } as const

const route = useRoute()
const slug = String(route.params.slug)
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const donnees = await useExplorerListe(`explorer-categorie-${slug}`, `/api/explorer/categories/${encodeURIComponent(slug)}`, page)
const fil = construireFilExplorer({ type: 'categorie', fil: donnees.value.fil, titre: donnees.value.titre, chemin: cheminCategorie(slug) })
const pagination = construirePaginationExplorer({ chemin: cheminCategorie(slug), page: donnees.value.page, pages: donnees.value.pages })

useSeoExplorer({
  type: 'categorie',
  libelle: donnees.value.titre,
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
        :enfants="entreesCategories(donnees.enfants)"
        :titre-enfants="TEXTES.enfants"
        :pagination="pagination"
      />
    </main>
    <MarketingPied />
  </div>
</template>
