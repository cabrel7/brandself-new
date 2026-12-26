<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'

// Une vitrine en carte : `portrait` (photo 4:5, nom et métier dessous) pour les grilles de catégorie et de lieu, `horizontale` (portrait à gauche,
// texte à droite) pour la recherche et les pays. Tout le cadre est un lien natif vers `/username` (lien étiré sur le nom). Aucune note, aucun
// badge « vérifié » : seulement les données réelles. `grande` : photo et texte plus grands (première place d'une grille).
const props = withDefaults(defineProps<{ vitrine: CarteVitrineDTO, disposition?: 'portrait' | 'horizontale', grande?: boolean }>(), { disposition: 'portrait', grande: false })

const href = computed(() => `/${props.vitrine.username}`)
const situation = computed(() => [props.vitrine.metier, props.vitrine.ville].filter(Boolean).join(', '))
const sizes = computed(() => (props.grande ? '(min-width: 1024px) 45vw, 100vw' : '(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 50vw'))
</script>

<template>
  <li class="group relative m-0 flex" :class="disposition === 'portrait' ? 'flex-col' : 'gap-4 border-t border-encre pt-4 md:gap-6'">
    <div class="overflow-hidden rounded-sm bg-surface" :class="disposition === 'portrait' ? 'aspect-4/5' : 'aspect-4/5 h-fit w-28 shrink-0 md:w-36'">
      <ExplorerPortrait :vitrine="vitrine" :sizes="disposition === 'portrait' ? sizes : '144px'" class="transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
    </div>
    <div class="min-w-0" :class="disposition === 'portrait' ? 'mt-3' : ''">
      <p class="m-0 font-(family-name:--font-titre) leading-tight font-medium text-encre" :class="grande ? 'text-(length:--fs-32)' : disposition === 'portrait' ? 'text-(length:--fs-20)' : 'text-(length:--fs-24)'">
        <NuxtLink :to="href" class="text-encre no-underline decoration-1 underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
          {{ vitrine.nomAffiche }}
        </NuxtLink>
      </p>
      <p class="m-0 mt-1 text-(length:--fs-14) font-medium text-encre">
        {{ situation }}
      </p>
      <p v-if="vitrine.accroche" class="m-0 mt-1 text-(length:--fs-14) text-texte-secondaire" :class="disposition === 'portrait' && !grande ? 'line-clamp-2' : 'line-clamp-3 max-w-[48ch]'">
        {{ vitrine.accroche }}
      </p>
    </div>
  </li>
</template>
