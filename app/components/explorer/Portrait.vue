<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import { initialesDe } from '~/utils/explorer-carte'

// Portrait d'une vitrine : sa photo, ou, à défaut, un monogramme (initiales sur dégradé de la palette). Le cadre est fourni par
// le parent (taille, forme) ; ici seulement le contenu qui le remplit.
const props = defineProps<{ vitrine: Pick<CarteVitrineDTO, 'nomAffiche' | 'photo'>, sizes: string, prioritaire?: boolean }>()

const aUnePhoto = computed(() => props.vitrine.photo.url !== '')
const initiales = computed(() => initialesDe(props.vitrine.nomAffiche))
</script>

<template>
  <ExplorerImage v-if="aUnePhoto" :media="vitrine.photo" :sizes="sizes" :prioritaire="prioritaire" class="size-full object-cover object-top" />
  <span v-else class="grid size-full place-items-center bg-linear-to-br from-accent-doux to-surface font-(family-name:--font-titre) text-[clamp(1.5rem,6vw,3.5rem)] font-medium text-accent-texte" aria-hidden="true">{{ initiales }}</span>
</template>
