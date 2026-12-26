<script setup lang="ts">
import type { VitrineServiceExplorerDTO } from '#shared/dto/explorer'

// Qui propose : petit portrait, nom, métier et ville. Texte seul (la carte qui le contient porte déjà le lien).
const props = withDefaults(defineProps<{ vitrine: VitrineServiceExplorerDTO, sombre?: boolean, grand?: boolean }>(), { sombre: false, grand: false })

const situation = computed(() => [props.vitrine.metier, props.vitrine.ville].filter(Boolean).join(', '))
</script>

<template>
  <p class="m-0 flex min-w-0 items-center gap-3 text-(length:--fs-14) leading-snug">
    <span class="shrink-0 overflow-hidden rounded-full bg-surface" :class="grand ? 'size-14' : 'size-9'" aria-hidden="true">
      <ExplorerPortrait v-if="vitrine.photo" :vitrine="{ nomAffiche: vitrine.nomAffiche, photo: vitrine.photo }" sizes="56px" />
    </span>
    <span class="min-w-0">
      <span class="block font-semibold" :class="sombre ? 'text-(--sur-nuit)' : 'text-encre'">{{ vitrine.nomAffiche }}</span>
      <span class="block" :class="sombre ? 'text-(--sur-nuit-doux)' : 'text-texte-secondaire'">{{ situation }}</span>
    </span>
  </p>
</template>
