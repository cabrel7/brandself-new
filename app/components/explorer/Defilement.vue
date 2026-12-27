<script setup lang="ts">
// Pied d'une liste à défilement infini : sentinelle observée, indicateur discret, compteur « 12 sur 60 », erreur avec nouvel essai,
// et, sans JavaScript, un lien `rel="next"` vers la page suivante. Jamais de pagination à numéros.
import type { EtatDefilement } from '~/composables/useDefilementInfini'

const props = defineProps<{
  etat: EtatDefilement
  /** Adresse de la page suivante (lecture sans JavaScript) ; `null` : dernière page. */
  hrefSuivant: string | null
  /** « services », « professionnels », « vitrines » : le compteur dit « 12 sur 60 vitrines ». */
  unite: string
}>()

/** Une liste qui tient en une page n'a pas besoin de compteur (« 5 sur 5 » ne dit rien). */
const plusieursPages = computed(() => props.hrefSuivant !== null || props.etat.affiches > props.etat.items.length)
/** L'API ne donne qu'un nombre borné de pages : au-delà, la liste s'arrête avant la fin, et il faut le dire. */
const tronquee = computed(() => props.etat.termine && props.etat.affiches < props.etat.total)
const actif = ref(false)
onMounted(() => { actif.value = true })
useHead({ link: computed(() => (props.hrefSuivant ? [{ rel: 'next', href: props.hrefSuivant }] : [])) })

const TEXTES = { chargement: 'Chargement de la suite…', erreur: 'La suite ne s’affiche pas.', reessayer: 'Réessayer', suivante: 'Page suivante', preciser: 'Précisez votre recherche pour voir la suite.' } as const
</script>

<template>
  <div class="mt-10 flex flex-col items-center gap-3 text-(length:--fs-14) text-texte-secondaire">
    <!-- La sentinelle remonte de 1200 px au-dessus de la fin : la suite est là avant le pied de page, qui ne saute donc pas sous les yeux. -->
    <div class="pointer-events-none relative h-px w-full" aria-hidden="true">
      <div :ref="(element) => etat.poserSentinelle(element)" class="absolute inset-x-0 bottom-0 h-300" />
    </div>
    <div v-if="plusieursPages" class="h-0.5 w-40 overflow-hidden rounded-full bg-bordure" aria-hidden="true">
      <div class="h-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" :style="{ width: `${etat.total > 0 ? Math.min(100, (etat.affiches / etat.total) * 100) : 100}%` }" />
    </div>
    <p v-if="plusieursPages" class="m-0" aria-live="polite">
      <template v-if="etat.enCours">
        {{ TEXTES.chargement }}
      </template>
      <template v-else>
        <strong class="text-encre">{{ etat.affiches }}</strong> sur {{ etat.total }} {{ unite }}
      </template>
    </p>
    <p v-if="tronquee" class="m-0 text-center text-(length:--fs-16) font-semibold text-encre">
      {{ TEXTES.preciser }}
    </p>
    <div v-if="etat.erreur" role="alert" class="flex items-center gap-3">
      <span class="font-semibold text-erreur">{{ TEXTES.erreur }}</span>
      <BsButton variant="contour" @click="etat.reessayer()">
        {{ TEXTES.reessayer }}
      </BsButton>
    </div>
    <!-- Lien natif dans le HTML rendu serveur (lecture sans JavaScript, robots). Une fois la page active, il reste dans le flux
         mais disparaît de l'écran : le défilement infini prend le relais. Le même lien est déclaré dans la tête (`rel="next"`). -->
    <a
      v-if="hrefSuivant"
      :href="hrefSuivant"
      rel="next"
      :class="actif ? 'sr-only' : 'inline-flex min-h-11 items-center font-semibold text-accent-texte'"
    >{{ TEXTES.suivante }}</a>
  </div>
</template>
