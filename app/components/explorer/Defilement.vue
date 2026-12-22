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

const actif = ref(false)
onMounted(() => { actif.value = true })
useHead({ link: computed(() => (props.hrefSuivant ? [{ rel: 'next', href: props.hrefSuivant }] : [])) })

const TEXTES = { chargement: 'Chargement de la suite…', erreur: 'La suite ne s’affiche pas.', reessayer: 'Réessayer', suivante: 'Page suivante' } as const
</script>

<template>
  <div class="mt-10 flex flex-col items-center gap-3 text-(length:--fs-14) text-texte-secondaire">
    <div :ref="(element) => etat.poserSentinelle(element)" class="h-px w-full" aria-hidden="true" />
    <div class="h-0.5 w-40 overflow-hidden rounded-full bg-bordure" aria-hidden="true">
      <div class="h-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" :style="{ width: `${etat.total > 0 ? Math.min(100, (etat.affiches / etat.total) * 100) : 100}%` }" />
    </div>
    <p class="m-0" aria-live="polite">
      <template v-if="etat.enCours">
        {{ TEXTES.chargement }}
      </template>
      <template v-else>
        <strong class="text-encre">{{ etat.affiches }}</strong> sur {{ etat.total }} {{ unite }}
      </template>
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
