<script setup lang="ts">
import { cheminCategorie } from '#shared/explorer'
import { entreesCategories, hrefPageExplorer } from '~/utils/explorer-liste'
import { construireFilExplorer } from '~/utils/explorer-seo'

// Page d'une catégorie (domaine, catégorie ou métier) : rendu serveur, lecture seule.
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = { enfants: 'Les métiers de ce domaine' } as const

const route = useRoute()
const slug = String(route.params.slug)
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const donnees = await useExplorerListe(`explorer-categorie-${slug}`, `/api/explorer/categories/${encodeURIComponent(slug)}`, page)
const fil = construireFilExplorer({ type: 'categorie', fil: donnees.value.fil, titre: donnees.value.titre, chemin: cheminCategorie(slug) })
const url = `/api/explorer/categories/${encodeURIComponent(slug)}`
const defilement = useDefilementPageListe(url, donnees)
const hrefSuivant = donnees.value.page < donnees.value.pages ? hrefPageExplorer(cheminCategorie(slug), {}, donnees.value.page + 1) : null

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
  <ExplorerCadre libre>
    <ExplorerPageListe
      :donnees="donnees"
      :fil="fil"
      :enfants="entreesCategories(donnees.enfants)"
      :titre-enfants="TEXTES.enfants"
      :vitrines="defilement.items"
      :defilement="defilement"
      :href-suivant="hrefSuivant"
      conseils
    />
  </ExplorerCadre>
</template>
