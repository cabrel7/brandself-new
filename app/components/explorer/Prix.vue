<script setup lang="ts">
import type { MiniServiceExplorerDTO } from '#shared/dto/explorer'
import { libellePrix } from '~/utils/explorer-accueil'
import { dureeLisible } from '~/utils/explorer-budget'

// Prix de départ d'un service (ou « Gratuit », « Sur devis »), suivi de sa durée quand elle est connue. Du texte, jamais une pastille, à la couleur du
// texte : l'accent est réservé à ce qui se touche.
const props = withDefaults(defineProps<{
  service: Pick<MiniServiceExplorerDTO, 'tarif' | 'prixMontant' | 'prixDevise'> & { dureeMin?: number | null }
  taille?: 'petite' | 'moyenne' | 'grande'
  sombre?: boolean
}>(), { taille: 'moyenne', sombre: false })

const TAILLES = { petite: 'text-(length:--fs-16)', moyenne: 'text-(length:--fs-20)', grande: 'text-(length:--fs-32)' } as const
const duree = computed(() => dureeLisible(props.service.dureeMin ?? null))
</script>

<template>
  <p class="m-0 flex flex-wrap items-baseline gap-x-3">
    <span class="font-(family-name:--font-titre) leading-tight font-medium whitespace-nowrap" :class="[TAILLES[taille], sombre ? 'text-(--sur-nuit)' : 'text-encre']">{{ libellePrix(service) }}</span>
    <span v-if="duree" class="text-(length:--fs-14) whitespace-nowrap" :class="sombre ? 'text-(--sur-nuit-doux)' : 'text-texte-secondaire'">{{ duree }}</span>
  </p>
</template>
