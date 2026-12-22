<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import { initialesDe } from '~/utils/explorer-carte'

// Un professionnel = une ligne : pastille ronde (photo modérée, 56 px, ou initiales), nom, métier · ville, accroche.
// Toute la ligne est un lien natif `<a href="/username">`. Aucune note, aucun badge « vérifié » : seulement les données réelles.
const props = defineProps<{ vitrine: CarteVitrineDTO }>()

const TEXTES = { voir: 'Voir la vitrine' } as const
const href = computed(() => `/${props.vitrine.username}`)
const situation = computed(() => [props.vitrine.metier, props.vitrine.ville].filter(Boolean).join(' · '))
</script>

<template>
  <li class="m-0 list-none border-b border-bordure" data-teinte="peche">
    <a :href="href" class="group flex min-h-(--cible-tactile) items-center gap-4 px-1 py-4 text-encre no-underline transition-colors hover:bg-surface md:px-3">
      <img
        v-if="vitrine.photo.url"
        :src="vitrine.photo.url"
        :srcset="vitrine.photo.srcset || undefined"
        sizes="56px"
        width="56"
        height="56"
        alt=""
        loading="lazy"
        decoding="async"
        class="size-14 shrink-0 rounded-full bg-(--teinte-fond) object-cover"
      >
      <span v-else class="grid size-14 shrink-0 place-items-center rounded-full bg-(--teinte-fond) font-(family-name:--font-titre) font-semibold text-(--teinte-fort)" aria-hidden="true">{{ initialesDe(vitrine.nomAffiche) }}</span>
      <span class="flex min-w-0 flex-1 flex-col gap-0.5">
        <span class="font-(family-name:--font-titre) text-(length:--fs-20) leading-tight font-medium">{{ vitrine.nomAffiche }}</span>
        <span class="text-(length:--fs-14) text-texte-secondaire">{{ situation }}</span>
        <span v-if="vitrine.accroche" class="line-clamp-1 text-(length:--fs-14) text-texte-secondaire">{{ vitrine.accroche }}</span>
      </span>
      <span class="hidden shrink-0 items-center gap-1 text-(length:--fs-14) font-semibold text-accent-texte sm:inline-flex">
        {{ TEXTES.voir }}
        <UIcon name="i-ph-arrow-right" class="size-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
      </span>
      <UIcon name="i-ph-caret-right" class="size-5 shrink-0 text-texte-secondaire sm:hidden" aria-hidden="true" />
    </a>
  </li>
</template>
