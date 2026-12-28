<script setup lang="ts">
import type { CarteServiceExplorerDTO, PageServicesExplorerDTO } from '#shared/dto/explorer'
import { cleDeVitrine } from '~/utils/explorer-filtres'
import { hrefPlancheServices } from '~/utils/explorer-services'
import type { FiltresServices } from '~/utils/explorer-services'

// Planche des services, filtrée ou entière : la page rendue par le serveur, puis la suite au défilement.
const props = defineProps<{ donnees: PageServicesExplorerDTO, filtres: FiltresServices }>()

const TEXTES = {
  unite: 'services',
  vide: 'Aucun service ne réunit ces critères',
  videMessage: 'Retirez un filtre ci-dessus, ou repartez de l’ensemble des services.',
  tout: 'Voir tous les services',
} as const

const { services, page, pages, total } = props.donnees
const defilement = useDefilementInfini<CarteServiceExplorerDTO>({
  initial: { items: services, page, pages, total },
  cle: cleDeVitrine,
  charger: async (numero, signal) => {
    const suite = await chargerPageDeListe<PageServicesExplorerDTO>(demandeServices(props.filtres), numero, signal)
    return { items: suite.services, page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const hrefSuivant = page < pages ? hrefPlancheServices(props.filtres, page + 1) : null
</script>

<template>
  <div class="mx-auto w-full max-w-290 px-4 pb-16 md:px-6 md:pb-24">
    <ExplorerEtatVide v-if="defilement.items.length === 0" :titre="TEXTES.vide" :message="TEXTES.videMessage" :href="hrefPlancheServices({})" :libelle="TEXTES.tout" />
    <template v-else>
      <ExplorerServicesPlanche :services="defilement.items" />
      <ExplorerDefilement :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
    </template>
  </div>
</template>
