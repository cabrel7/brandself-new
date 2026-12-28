<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import { prenomDe } from '~/utils/explorer-accueil'

// Preuve réelle sous le champ de recherche : quelques professionnels présents, avec leur photo. Chaque visage mène à sa vitrine. Sur téléphone, la
// rangée défile et la suivante dépasse ; sur grand écran, cinq personnes côte à côte.
defineProps<{ vitrines: readonly CarteVitrineDTO[] }>()

const TEXTE_LISTE = 'Des professionnels à découvrir'
</script>

<template>
  <ul :aria-label="TEXTE_LISTE" class="m-0 flex snap-x list-none gap-3 overflow-x-auto p-0 [scrollbar-width:none] max-lg:-mx-4 max-lg:px-4 max-lg:scroll-px-4 md:max-lg:-mx-6 md:max-lg:px-6 lg:grid lg:grid-cols-5 lg:gap-5 lg:overflow-visible [&::-webkit-scrollbar]:hidden">
    <li v-for="vitrine in vitrines" :key="vitrine.username" class="m-0 w-25 shrink-0 snap-start md:w-32 lg:w-auto">
      <NuxtLink :to="`/${vitrine.username}`" data-focus="interne" class="group flex flex-col gap-2 text-(--sur-nuit) no-underline lg:flex-row lg:items-end lg:gap-3">
        <span class="block aspect-4/5 w-full shrink-0 overflow-hidden rounded-sm bg-(--nuit-carte) lg:w-24">
          <ExplorerPortrait :vitrine="vitrine" sizes="(min-width: 1024px) 96px, 128px" class="transition-transform duration-500 ease-out group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
        </span>
        <span data-masque="texte" class="min-w-0 text-(length:--fs-14) leading-snug">
          <span class="block font-semibold group-hover:underline"><span aria-hidden="true">{{ prenomDe(vitrine.nomAffiche) }}</span><span class="sr-only">{{ vitrine.nomAffiche }}</span></span>
          <span class="line-clamp-2 text-(--sur-nuit-doux)">{{ vitrine.metier }}<span class="max-lg:sr-only"><template v-if="vitrine.ville">, {{ vitrine.ville }}</template></span></span>
        </span>
      </NuxtLink>
    </li>
  </ul>
</template>
