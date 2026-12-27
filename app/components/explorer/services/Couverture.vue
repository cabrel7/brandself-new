<script setup lang="ts">
import type { PageServicesExplorerDTO } from '#shared/dto/explorer'
import { FORMES_RAYON, composerCouverture } from '~/utils/explorer-services'

// Vue d'ensemble de la page Services : un service en ouverture, quatre domaines choisis par le jour (quatre mises en page), le budget et les services
// gratuits entre eux, puis tous les autres domaines par leur nom. Un même service n'y paraît qu'une fois ; la liste entière a sa propre planche.
const props = defineProps<{ donnees: PageServicesExplorerDTO }>()

/** Rayons montrés avant « Votre budget », puis avant les services gratuits. */
const RAYONS_AVANT_BUDGET = 2
const RAYONS_AVANT_GRATUITS = 3

// Le serveur et le navigateur composent la page du même jour.
const jour = useState('explorer-services-jour', () => new Date().toISOString())
const couverture = computed(() => composerCouverture({
  rayons: props.donnees.rayons ?? [],
  gratuits: props.donnees.gratuits ?? [],
  domaines: props.donnees.facettes.domaines,
}, new Date(jour.value)))
const rayons = computed(() => couverture.value.rayons.map((rayon, index) => ({ rayon, forme: FORMES_RAYON[index] ?? FORMES_RAYON[0] })))
const avecBudget = computed(() => props.donnees.facettes.tranches.some(({ nombre }) => nombre > 0))
</script>

<template>
  <div>
    <ExplorerServicesUne v-if="couverture.une" :service="couverture.une" class="mb-6 md:mb-10" />
    <ExplorerServicesRayon v-for="{ rayon, forme } in rayons.slice(0, RAYONS_AVANT_BUDGET)" :key="rayon.slug" :rayon="rayon" :forme="forme" />
    <ExplorerServicesBudget v-if="avecBudget" :tranches="donnees.facettes.tranches" />
    <ExplorerServicesRayon v-for="{ rayon, forme } in rayons.slice(RAYONS_AVANT_BUDGET, RAYONS_AVANT_GRATUITS)" :key="rayon.slug" :rayon="rayon" :forme="forme" />
    <ExplorerServicesGratuits v-if="couverture.gratuits.length > 0" :services="couverture.gratuits" />
    <ExplorerServicesRayon v-for="{ rayon, forme } in rayons.slice(RAYONS_AVANT_GRATUITS)" :key="rayon.slug" :rayon="rayon" :forme="forme" />
    <ExplorerServicesAutresDomaines :domaines="couverture.autres" :total="donnees.total" />
  </div>
</template>
