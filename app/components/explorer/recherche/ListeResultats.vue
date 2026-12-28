<script setup lang="ts">
import type { CarteResultatExplorerDTO } from '#shared/dto/explorer'

// Résultats dans l'ordre de l'API : le plus proche de la demande d'abord, en grand, puis deux par rangée. Le dernier, s'il restait seul, prend la largeur.
const props = withDefaults(defineProps<{
  resultats: readonly CarteResultatExplorerDTO[]
  /** Nombre final, une fois la suite chargée : la forme ne change pas en cours de route. */
  nombre: number
  niveau?: 'h2' | 'h3'
}>(), { niveau: 'h2' })

const estLarge = (index: number): boolean => index === 0 || (index === props.nombre - 1 && props.nombre % 2 === 0)
</script>

<template>
  <ul class="m-0 grid list-none gap-x-8 gap-y-12 p-0 md:grid-cols-2 lg:gap-x-12 lg:gap-y-16">
    <ExplorerRechercheCarteResultat v-for="(resultat, index) in resultats" :key="resultat.username" :resultat="resultat" :large="estLarge(index)" :prioritaire="index === 0" :niveau="niveau" :class="estLarge(index) ? 'md:col-span-2' : ''" />
  </ul>
</template>
