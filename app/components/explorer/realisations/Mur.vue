<script setup lang="ts">
import type { RealisationExplorerDTO } from '#shared/dto/explorer'
import { cleDeVitrine } from '~/utils/explorer-filtres'
import { composerMur, formatImage } from '~/utils/explorer-realisations'

// Le mur : par tableaux de huit, une pièce maîtresse avec son texte à côté (à gauche, puis à droite), puis des rangées où chaque image garde son format
// (même hauteur, largeurs proportionnelles : aucun recadrage). Sur téléphone, une rangée se plie. Chaque image mène à la vitrine de son auteur.
const props = defineProps<{ realisations: readonly RealisationExplorerDTO[] }>()

const tableaux = computed(() => composerMur(props.realisations))
/** Hauteur visée sur téléphone (rem) : deux ou trois images par ligne selon leur format. */
const HAUTEUR_TELEPHONE_REM = 7
/** Une image seule sur sa ligne l'occupe entière : la somme des parts d'une ligne doit dépasser 1. */
const PART = 10
const estHaute = (realisation: RealisationExplorerDTO): boolean => formatImage(realisation) <= 1
const styleImage = (realisation: RealisationExplorerDTO) => ({ '--format': formatImage(realisation).toFixed(4), '--part': (formatImage(realisation) * PART).toFixed(2), '--base': `${(formatImage(realisation) * HAUTEUR_TELEPHONE_REM).toFixed(2)}rem` })
const situation = ({ vitrine }: RealisationExplorerDTO): string => [vitrine.metier, vitrine.ville].filter(Boolean).join(', ')
const classeImage = 'size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100'
</script>

<template>
  <div class="flex flex-col gap-12 md:gap-20">
    <ul v-for="(tableau, rang) in tableaux" :key="rang" class="m-0 flex list-none flex-col gap-8 p-0 md:gap-10">
      <li
        v-if="tableau.grande"
        class="group relative m-0 grid gap-4 max-md:-mx-4 md:items-end md:gap-8 lg:gap-12"
        :class="estHaute(tableau.grande)
          ? 'md:grid-cols-2'
          : (tableau.inverse ? 'md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]' : 'md:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]')"
      >
        <div class="overflow-hidden bg-surface md:rounded-sm" :class="tableau.inverse ? 'md:order-2' : ''" :style="{ aspectRatio: formatImage(tableau.grande) }">
          <ExplorerImage :media="tableau.grande.image" :alt="tableau.grande.titre" :prioritaire="rang === 0" sizes="(min-width: 1280px) 750px, (min-width: 768px) 66vw, 100vw" :class="classeImage" />
        </div>
        <div class="max-md:px-4" :class="tableau.inverse ? 'md:text-right' : ''">
          <h2 class="m-0 text-[clamp(1.75rem,3.4vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em] text-balance text-encre">
            {{ tableau.grande.titre }}
          </h2>
          <div class="mt-4 flex items-center gap-3" :class="tableau.inverse ? 'md:flex-row-reverse' : ''">
            <span class="size-14 shrink-0 overflow-hidden rounded-full bg-surface" aria-hidden="true">
              <ExplorerPortrait :vitrine="tableau.grande.vitrine" sizes="56px" />
            </span>
            <p class="m-0 text-(length:--fs-14) leading-snug text-texte-secondaire">
              <NuxtLink :to="`/${tableau.grande.vitrine.username}`" class="block text-(length:--fs-16) font-semibold text-encre no-underline underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
                {{ tableau.grande.vitrine.nomAffiche }}
              </NuxtLink>
              {{ situation(tableau.grande) }}
            </p>
          </div>
        </div>
      </li>
      <li v-for="rangee in tableau.rangees" :key="rangee[0] ? cleDeVitrine(rangee[0]) : ''" class="m-0">
        <ul class="m-0 flex list-none flex-wrap gap-x-3 gap-y-6 p-0 md:flex-nowrap md:gap-x-5">
          <li v-for="realisation in rangee" :key="cleDeVitrine(realisation)" class="group relative m-0 min-w-0 shrink grow-(--part) basis-(--base) md:basis-0" :style="styleImage(realisation)">
            <div class="aspect-(--format) overflow-hidden rounded-sm bg-surface">
              <ExplorerImage :media="realisation.image" :alt="realisation.titre" sizes="(min-width: 1280px) 440px, (min-width: 768px) 40vw, 60vw" :class="classeImage" />
            </div>
            <p class="m-0 mt-2.5 leading-snug font-semibold text-balance text-encre max-md:text-(length:--fs-14)">
              {{ realisation.titre }}
            </p>
            <p class="m-0 mt-0.5 text-(length:--fs-14) leading-snug text-texte-secondaire">
              <NuxtLink :to="`/${realisation.vitrine.username}`" class="text-encre no-underline underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">{{ realisation.vitrine.nomAffiche }}</NuxtLink>, {{ situation(realisation) }}
            </p>
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>
