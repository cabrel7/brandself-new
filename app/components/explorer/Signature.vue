<script setup lang="ts">
import type { VitrineServiceExplorerDTO } from '#shared/dto/explorer'

// Qui propose : nom, métier et ville. Le petit portrait n'accompagne que les grandes entrées (`avatar`) : répété à chaque ligne, il ne dit plus rien.
// Texte seul (la carte qui le contient porte déjà le lien).
const props = withDefaults(defineProps<{ vitrine: VitrineServiceExplorerDTO, sombre?: boolean, avatar?: boolean }>(), { sombre: false, avatar: false })

const situation = computed(() => [props.vitrine.metier, props.vitrine.ville].filter(Boolean).join(', '))
</script>

<template>
  <p class="m-0 flex min-w-0 items-center gap-3 text-(length:--fs-14) leading-snug">
    <span v-if="avatar && vitrine.photo" class="size-14 shrink-0 overflow-hidden rounded-full bg-surface" aria-hidden="true">
      <ExplorerPortrait :vitrine="{ nomAffiche: vitrine.nomAffiche, photo: vitrine.photo }" sizes="56px" />
    </span>
    <span class="min-w-0">
      <span class="font-semibold" :class="[avatar ? 'block' : '', sombre ? 'text-(--sur-nuit)' : 'text-encre']">{{ vitrine.nomAffiche }}</span><span v-if="!avatar" :class="sombre ? 'text-(--sur-nuit-doux)' : 'text-texte-secondaire'">, </span>
      <span :class="[avatar ? 'block' : '', sombre ? 'text-(--sur-nuit-doux)' : 'text-texte-secondaire']">{{ situation }}</span>
    </span>
  </p>
</template>
