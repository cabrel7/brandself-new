<script setup lang="ts">
import { cheminLieu } from '#shared/explorer'
import { hrefPageExplorer } from '~/utils/explorer-liste'
import { construireFilExplorer } from '~/utils/explorer-seo'

// Page d'un pays : les villes, puis les professionnels présents. Rendu serveur, lecture seule.
definePageMeta({ key: (route) => route.fullPath })

const route = useRoute()
const pays = String(route.params.pays).toLowerCase()
const chemin = cheminLieu(pays)
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const donnees = await useExplorerListe(`explorer-lieu-${pays}`, `/api/explorer/lieux/${encodeURIComponent(pays)}`, page)
const fil = construireFilExplorer({ type: 'pays', fil: donnees.value.fil, titre: donnees.value.titre, chemin })
const defilement = useDefilementPageListe(`/api/explorer/lieux/${encodeURIComponent(pays)}`, donnees)
const hrefSuivant = donnees.value.page < donnees.value.pages ? hrefPageExplorer(chemin, {}, donnees.value.page + 1) : null
const { data: realisations } = await useExplorerRealisationsDe(`pays-${pays}-${page}`, donnees.value.vitrines, 'par-ville')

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
  <ExplorerCadre libre>
    <ExplorerPagePays
      :pays="pays"
      :donnees="donnees"
      :fil="fil"
      :vitrines="defilement.items"
      :realisations="realisations"
      :defilement="defilement"
      :href-suivant="hrefSuivant"
    />
  </ExplorerCadre>
</template>
