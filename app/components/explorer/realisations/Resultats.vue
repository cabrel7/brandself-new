<script setup lang="ts">
import type { PageRealisationsExplorerDTO, RealisationExplorerDTO } from '#shared/dto/explorer'
import { cleDeVitrine } from '~/utils/explorer-filtres'
import type { FiltresListeExplorer } from '~/utils/explorer-filtres'
import { hrefRealisations } from '~/utils/explorer-realisations'

// Le mur des réalisations : la page rendue par le serveur, puis la suite au défilement.
const props = defineProps<{ donnees: PageRealisationsExplorerDTO, filtres: FiltresListeExplorer }>()

const TEXTES = { unite: 'réalisations' } as const
const { realisations, page, pages, total } = props.donnees
const defilement = useDefilementInfini<RealisationExplorerDTO>({
  initial: { items: realisations, page, pages, total },
  cle: cleDeVitrine,
  charger: async (numero, signal) => {
    const suite = await chargerPageDeListe<PageRealisationsExplorerDTO>(demandeRealisations(props.filtres), numero, signal)
    return { items: suite.realisations, page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const hrefSuivant = page < pages ? hrefRealisations(props.filtres, page + 1) : null
</script>

<template>
  <div>
    <ExplorerRealisationsMur :realisations="defilement.items" />
    <ExplorerDefilement :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
  </div>
</template>
