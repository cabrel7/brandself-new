<script setup lang="ts">
import { useFilsHero } from '~/composables/useFilsHero'

// Canvas des fils du hero : monté côté navigateur seulement (aucun balisage au rendu serveur). Il apparaît en fondu après le
// premier dessin ; avant, le hero montre son dégradé statique.
const canvas = ref<HTMLCanvasElement | null>(null)
const pret = ref(false)
const monte = ref(false)

useFilsHero(canvas, () => { pret.value = true })
onMounted(() => { monte.value = true })
</script>

<template>
  <canvas
    v-if="monte"
    ref="canvas"
    aria-hidden="true"
    class="absolute inset-0 -z-10 size-full opacity-0 transition-opacity duration-1000 ease-out motion-reduce:transition-none"
    :class="{ 'opacity-100!': pret }"
  />
</template>
