<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'

// Une vitrine = une LIGNE (pas une carte) : photo, nom, métier · ville, accroche sur 2 lignes. Toute la ligne est
// un lien `<a href="/username">` (au moins 44 px). Lien natif, pas de navigation interne : la vitrine s'ouvre comme
// une page à part entière (rendu serveur, provenance lisible côté serveur).
const props = defineProps<{ vitrine: CarteVitrineDTO }>()

const href = computed(() => `/${props.vitrine.username}`)
const situation = computed(() => [props.vitrine.metier, props.vitrine.ville].filter((partie) => partie).join(' · '))
</script>

<template>
  <li class="m-0 list-none">
    <a
      :href="href"
      class="flex min-h-(--cible-tactile) items-start gap-3 rounded-(--rayon-interne) border border-bordure p-3 text-encre no-underline transition-colors hover:bg-surface"
    >
      <img
        :src="vitrine.photo.url"
        :srcset="vitrine.photo.srcset"
        sizes="56px"
        width="56"
        height="56"
        alt=""
        loading="lazy"
        decoding="async"
        class="size-14 shrink-0 rounded-full bg-accent-doux object-cover"
      >
      <span class="flex min-w-0 flex-col gap-1">
        <span class="font-(family-name:--font-titre) text-(length:--fs-20) leading-tight font-medium">{{ vitrine.nomAffiche }}</span>
        <span class="text-(length:--fs-14) font-semibold text-accent-texte">{{ situation }}</span>
        <span class="line-clamp-2 text-(length:--fs-14) text-texte-secondaire">{{ vitrine.accroche }}</span>
      </span>
    </a>
  </li>
</template>
