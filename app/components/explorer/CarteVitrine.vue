<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'

// Une vitrine en carte : `portrait` (grande photo 3:4, nom et métier dessous) pour les grilles de catégorie et de lieu,
// `horizontale` (portrait à gauche, texte à droite) pour la recherche. Tout le cadre est un lien natif vers `/username`
// (lien étiré sur le nom). Aucune note, aucun badge « vérifié » : seulement les données réelles.
const props = withDefaults(defineProps<{ vitrine: CarteVitrineDTO, disposition?: 'portrait' | 'horizontale' }>(), { disposition: 'portrait' })

const TEXTES = { voir: 'Voir la vitrine' } as const
const href = computed(() => `/${props.vitrine.username}`)
const situation = computed(() => [props.vitrine.metier, props.vitrine.ville].filter(Boolean).join(' · '))
</script>

<template>
  <li v-if="disposition === 'portrait'" class="group relative m-0 flex flex-col">
    <div class="aspect-3/4 overflow-hidden rounded-(--rayon-carte) bg-accent-doux">
      <ExplorerPortrait :vitrine="vitrine" sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 50vw" class="transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
    </div>
    <p class="m-0 mt-3 font-(family-name:--font-titre) text-(length:--fs-20) leading-tight font-medium text-encre">
      <NuxtLink :to="href" class="text-encre no-underline after:absolute after:inset-0 after:content-['']">
        {{ vitrine.nomAffiche }}
      </NuxtLink>
    </p>
    <p class="m-0 mt-1 text-(length:--fs-14) text-texte-secondaire">
      {{ situation }}
    </p>
    <p v-if="vitrine.accroche" class="m-0 mt-1 line-clamp-2 text-(length:--fs-14) text-texte-secondaire">
      {{ vitrine.accroche }}
    </p>
  </li>
  <li v-else class="group relative m-0 flex items-center gap-4 rounded-(--rayon-carte) bg-surface p-3 md:gap-5 md:p-4">
    <div class="aspect-3/4 w-20 shrink-0 overflow-hidden rounded-(--rayon-interne) bg-accent-doux md:w-24">
      <ExplorerPortrait :vitrine="vitrine" sizes="96px" />
    </div>
    <div class="min-w-0">
      <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-20) leading-tight font-medium text-encre">
        {{ vitrine.nomAffiche }}
      </p>
      <p class="m-0 mt-1 text-(length:--fs-14) font-medium text-encre">
        {{ situation }}
      </p>
      <p v-if="vitrine.accroche" class="m-0 mt-1 line-clamp-2 text-(length:--fs-14) text-texte-secondaire">
        {{ vitrine.accroche }}
      </p>
      <NuxtLink :to="href" class="mt-2 inline-flex min-h-(--cible-tactile) items-center gap-1 text-(length:--fs-14) font-semibold text-accent-texte no-underline after:absolute after:inset-0 after:content-['']">
        {{ TEXTES.voir }}
        <span class="sr-only"> : {{ vitrine.nomAffiche }}</span>
        <UIcon name="i-ph-arrow-right" class="size-4 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" />
      </NuxtLink>
    </div>
  </li>
</template>
