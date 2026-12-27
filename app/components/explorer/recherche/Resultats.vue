<script setup lang="ts">
import type { CarteResultatExplorerDTO, RechercheDTO } from '#shared/dto/explorer'
import type { FiltresRecherche } from '~/composables/useExplorer'
import { hrefRecherche } from '~/utils/explorer-liste'

// Résultats d'une recherche : la page rendue par le serveur, puis la suite au défilement.
const props = defineProps<{ donnees: RechercheDTO, filtres: Omit<FiltresRecherche, 'page'> }>()

const TEXTES = { unite: 'professionnels' } as const
const { resultats, page, pages, total } = props.donnees
const defilement = useDefilementInfini<CarteResultatExplorerDTO>({
  initial: { items: resultats, page, pages, total },
  cle: (vitrine) => vitrine.username,
  charger: async (numero, signal) => {
    const suite = await chargerPageRecherche(props.filtres, numero, signal)
    return { items: suite.resultats, page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const hrefSuivant = page < pages ? hrefRecherche({ ...props.filtres }, page + 1) : null
const nombreFinal = computed(() => defilement.total - (defilement.affiches - defilement.items.length))
</script>

<template>
  <div>
    <ExplorerRechercheListeResultats :resultats="defilement.items" :nombre="nombreFinal" />
    <ExplorerDefilement :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
  </div>
</template>
