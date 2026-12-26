<script setup lang="ts">
import { cheminLieu } from '#shared/explorer'
import { hrefPageExplorer } from '~/utils/explorer-liste'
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
const defilement = useDefilementPageListe(`/api/explorer/lieux/${encodeURIComponent(pays)}/${encodeURIComponent(ville)}`, donnees)
const hrefSuivant = donnees.value.page < donnees.value.pages ? hrefPageExplorer(chemin, {}, donnees.value.page + 1) : null
const { data: realisations } = await useExplorerRealisationsDe(`ville-${pays}-${ville}-${page}`, donnees.value.vitrines)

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
  <ExplorerCadre libre>
    <ExplorerPageVille
      :pays="pays"
      :ville="ville"
      :donnees="donnees"
      :fil="fil"
      :vitrines="defilement.items"
      :realisations="realisations"
      :defilement="defilement"
      :href-suivant="hrefSuivant"
    />
  </ExplorerCadre>
</template>
