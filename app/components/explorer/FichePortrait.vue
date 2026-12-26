<script setup lang="ts">
import type { FicheProfessionnelExplorerDTO } from '#shared/dto/explorer'
import { realisationDetailHref } from '#shared/realisations'
import type { FormeFiche } from '~/utils/explorer-professionnels'

// Fiche d'un professionnel : son portrait d'abord, puis son nom, son métier et sa ville, son accroche et ses services avec leur prix. Toute la fiche mène
// à sa vitrine (lien étiré) ; ses réalisations restent des liens à part, au-dessus. Trois formes : `large` (portrait, texte, réalisations ; `inverse` met
// le portrait à droite), `duo` (portrait à gauche du texte), `trio` (portrait au-dessus). Seules les données réelles sont montrées.
const props = withDefaults(defineProps<{
  fiche: FicheProfessionnelExplorerDTO
  forme?: FormeFiche
  inverse?: boolean
  /** Ce que le titre du groupe dit déjà : inutile de le répéter. */
  sauf?: 'metier' | 'ville' | null
}>(), { forme: 'large', inverse: false, sauf: null })

const TEXTES = { voir: 'Voir la vitrine', realisations: 'Réalisations', services: 'Services' } as const
const href = computed(() => `/${props.fiche.username}`)
const situation = computed(() => [props.sauf === 'metier' ? null : props.fiche.metier, props.sauf === 'ville' ? null : props.fiche.ville].filter(Boolean).join(', '))
const large = computed(() => props.forme === 'large')
const avecRealisations = computed(() => large.value && props.fiche.realisations.length > 0)

const GRILLES = {
  duo: 'grid-cols-[7rem_minmax(0,1fr)] gap-x-5 md:grid-cols-1 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-7',
  trio: 'grid-cols-1 content-start',
} as const
const grille = computed(() => {
  if (props.forme !== 'large') return GRILLES[props.forme]
  if (!avecRealisations.value) return props.inverse ? 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-x-10 md:items-center' : 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-x-10 md:items-center'
  return props.inverse
    ? 'md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-x-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)_minmax(0,5fr)] lg:gap-x-10'
    : 'md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-x-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,5fr)_minmax(0,3fr)] lg:gap-x-10'
})
const sizes = computed(() => (large.value ? '(min-width: 1024px) 420px, (min-width: 768px) 40vw, 100vw' : props.forme === 'trio' ? '(min-width: 768px) 32vw, 100vw' : '(min-width: 1024px) 208px, (min-width: 768px) 45vw, 112px'))
</script>

<template>
  <article class="group/fiche relative grid gap-y-5" :class="grille">
    <div class="aspect-4/5 self-start overflow-hidden rounded-sm bg-surface" :class="[forme === 'trio' ? 'max-md:aspect-square' : '', forme === 'duo' ? 'md:max-lg:aspect-square' : '', inverse ? 'md:order-2 lg:order-3' : '']">
      <ExplorerPortrait :vitrine="fiche" :sizes="sizes" class="transition-transform duration-500 ease-out group-hover/fiche:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover/fiche:scale-100" />
    </div>

    <div class="min-w-0" :class="[large ? 'lg:self-center' : '', inverse ? 'md:order-1 lg:order-2' : '']">
      <h3 class="m-0 font-(family-name:--font-titre) leading-[1.08] font-medium tracking-[-0.02em] text-balance text-encre" :class="large ? 'text-[clamp(2rem,3.6vw,3rem)]' : 'text-(length:--fs-24)'">
        {{ fiche.nomAffiche }}
      </h3>
      <p v-if="situation" class="m-0 mt-1 font-medium text-encre">
        {{ situation }}
      </p>
      <p v-if="fiche.accroche" class="m-0 mt-3 max-w-[44ch] text-texte-secondaire" :class="large ? '' : 'line-clamp-3'">
        {{ fiche.accroche }}
      </p>
      <ul v-if="fiche.services.length > 0" class="m-0 mt-4 list-none p-0" :aria-label="TEXTES.services">
        <li v-for="service in fiche.services" :key="service.titre" class="m-0 flex flex-wrap items-baseline justify-between gap-x-4 border-t border-bordure py-2.5">
          <span class="min-w-0 text-encre">{{ service.titre }}</span>
          <ExplorerPrix :service="service" taille="petite" />
        </li>
      </ul>
      <NuxtLink :to="href" class="mt-1 inline-flex min-h-(--cible-tactile) items-center font-semibold text-accent-texte underline underline-offset-4 after:absolute after:inset-0 after:content-['']">
        {{ TEXTES.voir }}<span class="sr-only"> : {{ fiche.nomAffiche }}</span>
      </NuxtLink>
    </div>

    <ul v-if="avecRealisations" class="m-0 grid list-none grid-cols-2 gap-4 p-0 md:col-span-2 lg:col-span-1 lg:grid-cols-1 lg:content-between" :class="inverse ? 'md:order-3 lg:order-1' : ''" :aria-label="TEXTES.realisations">
      <li v-for="realisation in fiche.realisations" :key="realisation.slug" class="group/real relative z-10 m-0">
        <div class="aspect-4/3 overflow-hidden rounded-sm bg-surface">
          <ExplorerImage :media="realisation.image" :alt="realisation.titre" sizes="(min-width: 1024px) 20vw, 45vw" class="size-full object-cover" />
        </div>
        <p class="m-0 mt-2 text-(length:--fs-14) leading-snug">
          <NuxtLink :to="realisationDetailHref(fiche.username, realisation.slug)" class="text-encre no-underline underline-offset-4 group-hover/real:underline after:absolute after:inset-0 after:content-['']">
            {{ realisation.titre }}
          </NuxtLink>
        </p>
      </li>
    </ul>
  </article>
</template>
