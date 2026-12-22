<script setup lang="ts">
import { useFilsHero } from '~/composables/useFilsHero'

// Canvas des fils du hero : monté côté navigateur seulement (aucun balisage au rendu serveur). Il apparaît en fondu après le
// premier dessin ; avant, le hero montre son dégradé statique. Sous 1024 px, le canvas est une zone dédiée en bas du hero (estompée
// vers le haut) ; au-dessus, il couvre le hero et son bord gauche est estompé pour laisser le texte seul.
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
    class="absolute inset-x-0 bottom-0 -z-10 h-44 w-full opacity-0 transition-opacity duration-1000 ease-out [mask-image:linear-gradient(to_bottom,transparent,var(--fond)_30%)] motion-reduce:transition-none lg:inset-0 lg:h-full lg:[mask-image:linear-gradient(to_right,transparent_52%,var(--fond)_70%)]"
    :class="{ 'opacity-100!': pret }"
  />
</template>
