<script setup lang="ts">
import type { MediaDTO } from '#shared/dto/media'

// Image d'Explorer : dimensions déclarées (pas de saut de mise en page), `srcset` fourni par l'API, chargement différé sauf
// pour l'image principale de la page (`prioritaire`). Décorative par défaut : le texte voisin porte déjà le sens.
withDefaults(defineProps<{
  media: MediaDTO
  sizes: string
  alt?: string
  prioritaire?: boolean
}>(), { alt: '', prioritaire: false })
</script>

<template>
  <img
    :src="media.url"
    :srcset="media.srcset || undefined"
    :sizes="sizes"
    :width="media.largeur"
    :height="media.hauteur"
    :alt="alt"
    :loading="prioritaire ? undefined : 'lazy'"
    :fetchpriority="prioritaire ? 'high' : undefined"
    decoding="async"
    class="block"
  >
</template>
