<script setup lang="ts">
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { serviceDetailHref } from '#shared/services'

// Un service : sa photo (ou, à défaut, son titre en grand sous un filet), son prix, sa durée et la personne qui le propose. Toute la carte
// mène au service sur la vitrine. Seule une grande entrée illustrée porte le portrait de la personne. `ligne` : petite photo à gauche ; `pile` : photo au-dessus ; `texte` : typographie seule.
const props = withDefaults(defineProps<{
  service: CarteServiceExplorerDTO
  forme?: 'pile' | 'ligne' | 'texte'
  /** Une pile qui devient une ligne (petite photo à gauche) sous cette largeur : `md` (téléphone) ou `lg` (téléphone et tablette). */
  ligneSous?: 'md' | 'lg'
  /** Une pile dont la photo et le texte passent côte à côte sur tablette. */
  coteACoteTablette?: boolean
  /** Cadre de la photo (classe de ratio ou de hauteur), pour la forme `pile`. */
  cadre?: string
  sizes?: string
  grande?: boolean
  sombre?: boolean
  /** Niveau du titre : il suit celui de la rubrique qui contient la carte. */
  niveau?: 'h2' | 'h3' | 'h4'
}>(), { forme: 'pile', ligneSous: undefined, coteACoteTablette: false, cadre: 'aspect-4/3', sizes: '(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw', grande: false, sombre: false, niveau: 'h3' })

const href = computed(() => serviceDetailHref(props.service.vitrine.username, props.service.slug))
const image = computed(() => (props.forme === 'texte' ? null : props.service.image))
const detail = computed(() => props.service.inclus.join(', '))
const enLigne = computed(() => props.forme === 'ligne' && image.value !== null)
/** Classes écrites en entier : Tailwind ne lit pas une classe composée. */
const LIGNES = {
  md: { article: 'max-md:grid max-md:grid-cols-[6.5rem_minmax(0,1fr)] max-md:items-start max-md:gap-4', cadre: 'max-md:aspect-square', texte: 'max-md:pt-0', sizes: '(max-width: 767px) 104px' },
  lg: { article: 'max-lg:grid max-lg:grid-cols-[6.5rem_minmax(0,1fr)] max-lg:items-start max-lg:gap-4', cadre: 'max-lg:aspect-square', texte: 'max-lg:pt-0', sizes: '(max-width: 1023px) 104px' },
} as const
const COTE_A_COTE = { article: 'md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:items-center md:max-lg:gap-6', cadre: '', texte: 'md:max-lg:pt-0', sizes: '(min-width: 768px) and (max-width: 1023px) 45vw' } as const
/** Ce que la pile devient sur un écran plus étroit ; `null` : elle reste une pile. */
const repli = computed(() => {
  if (image.value === null || props.forme !== 'pile') return null
  return props.ligneSous ? LIGNES[props.ligneSous] : props.coteACoteTablette ? COTE_A_COTE : null
})
</script>

<template>
  <article class="group relative" :class="enLigne ? 'grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-4' : ['flex flex-col', repli?.article]">
    <div v-if="image" class="overflow-hidden rounded-sm bg-surface" :class="enLigne ? 'aspect-square' : [cadre, repli?.cadre]">
      <ExplorerImage
        :media="image"
        :sizes="enLigne ? '104px' : repli ? `${repli.sizes}, ${sizes}` : sizes"
        class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    </div>
    <div
      class="flex min-w-0 flex-col gap-2"
      :class="[image ? '' : 'border-t-2 pt-4', image || sombre ? '' : 'border-encre', image || !sombre ? '' : 'border-(--sur-nuit-doux)', image && !enLigne ? 'pt-4' : '', repli?.texte]"
    >
      <component
        :is="niveau"
        class="m-0 font-(family-name:--font-titre) leading-tight font-medium text-balance"
        :class="[grande || (!image && forme !== 'texte') ? 'text-[clamp(1.5rem,2.6vw,2rem)]' : enLigne ? 'text-[1.125rem]' : 'text-(length:--fs-20)', sombre ? 'text-(--sur-nuit)' : 'text-encre']"
      >
        <NuxtLink :to="href" class="text-inherit no-underline decoration-1 underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
          {{ service.titre }}
        </NuxtLink>
      </component>
      <p v-if="grande && detail" class="m-0 line-clamp-2 max-w-[52ch]" :class="sombre ? 'text-(--sur-nuit-doux)' : 'text-texte-secondaire'">
        {{ detail }}
      </p>
      <ExplorerPrix :service="service" :taille="enLigne ? 'petite' : 'moyenne'" :sombre="sombre" />
      <ExplorerSignature :vitrine="service.vitrine" :sombre="sombre" :avatar="grande && image !== null" class="mt-1" />
    </div>
  </article>
</template>
