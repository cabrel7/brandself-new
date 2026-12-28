<script setup lang="ts">
import type { CarteResultatExplorerDTO } from '#shared/dto/explorer'

// Un résultat de recherche, avec de quoi choisir sans ouvrir la vitrine : le visage et un travail côte à côte, dans un même cadre, puis qui c'est et le
// service qui répond à la demande, avec son prix et sa durée ; si aucun n'y répond, son accroche. Sans réalisation, l'accroche prend la place de l'image.
// `large` : photos à gauche, texte à droite (premier résultat, ou dernier d'une rangée incomplète). Sur téléphone, les photos sont basses : le nom, le
// service et le prix du premier résultat se lisent sans défiler. Toute la carte mène à la vitrine.
const props = withDefaults(defineProps<{
  resultat: CarteResultatExplorerDTO
  large?: boolean
  prioritaire?: boolean
  /** Niveau du nom : il suit le titre qui contient la liste. */
  niveau?: 'h2' | 'h3'
}>(), { large: false, prioritaire: false, niveau: 'h2' })

const TEXTES = { propose: 'Propose' } as const
const situation = computed(() => [props.resultat.metier, props.resultat.ville].filter(Boolean).join(', '))
const vignette = computed(() => props.resultat.realisationVignette ?? null)
const service = computed(() => {
  const trouve = props.resultat.serviceCorrespondant
  return trouve ? { titre: trouve.titre, tarif: trouve.tarif, prixMontant: trouve.prix, prixDevise: trouve.devise, dureeMin: trouve.duree } : null
})
/** L'accroche, si l'image ne la remplace pas déjà : toujours sans service à montrer ; avec un service, seulement sur une grande carte et hors téléphone. */
const accroche = computed(() => (vignette.value && (props.large || !service.value) ? props.resultat.accroche : ''))
</script>

<template>
  <li class="group relative m-0 grid content-start gap-4" :class="large ? 'md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-center md:gap-8 lg:gap-12' : ''">
    <div class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-1 overflow-hidden rounded-sm" :class="large ? 'h-44 md:h-80 lg:h-104' : 'h-44 md:h-56 lg:h-72'">
      <div class="overflow-hidden bg-surface">
        <ExplorerPortrait :vitrine="resultat" :prioritaire="prioritaire" sizes="(min-width: 1024px) 270px, 40vw" />
      </div>
      <div v-if="vignette" class="overflow-hidden bg-surface">
        <ExplorerImage
          :media="vignette.image"
          :alt="vignette.titre"
          :prioritaire="prioritaire"
          sizes="(min-width: 1024px) 400px, 60vw"
          class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
      </div>
      <p v-else class="m-0 flex items-end bg-accent-doux p-4 font-(family-name:--font-titre) text-(length:--fs-20) leading-snug text-encre md:p-6">
        <span class="line-clamp-5">{{ resultat.accroche }}</span>
      </p>
    </div>
    <div class="min-w-0">
      <component :is="niveau" class="m-0 font-(family-name:--font-titre) leading-[1.1] font-medium tracking-[-0.02em] text-balance text-encre" :class="large ? 'text-[clamp(1.75rem,3.6vw,2.75rem)]' : 'text-(length:--fs-24)'">
        <NuxtLink :to="`/${resultat.username}`" class="text-inherit no-underline decoration-1 underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
          {{ resultat.nomAffiche }}
        </NuxtLink>
      </component>
      <p class="m-0 mt-1 font-medium text-encre">
        {{ situation }}
      </p>
      <p v-if="accroche" class="m-0 mt-3 line-clamp-3 max-w-[44ch] text-texte-secondaire" :class="service ? 'max-md:hidden' : ''">
        {{ accroche }}
      </p>
      <div v-if="service" class="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-encre pt-3">
        <p class="m-0 min-w-0 text-encre">
          <span class="sr-only">{{ TEXTES.propose }} : </span>{{ service.titre }}
        </p>
        <ExplorerPrix :service="service" />
      </div>
    </div>
  </li>
</template>
