<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'
import { CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'

// Liste de vitrines d'Explorer : états distincts (erreur, vide, liste), avec défilement infini sous la liste quand `defilement` est fourni (voir
// useDefilementInfini). Jamais de bouton ni de pagination à numéros. Quatre mises en page, une par type de page.
const props = withDefaults(defineProps<{
  vitrines: readonly CarteVitrineDTO[]
  defilement?: EtatDefilement | null
  hrefSuivant?: string | null
  /** Le chargement a échoué : message + lien pour réessayer (`hrefReessayer`). */
  erreur?: boolean
  hrefReessayer?: string
  titreVide?: string
  messageVide?: string
  hrefVide?: string
  libelleVide?: string
  /** Vitrines existantes montrées quand la liste est vide. */
  secours?: readonly CarteVitrineDTO[]
  /** Lien discret « Créer ma vitrine » de l'état vide. */
  appel?: boolean
  /** `grille` : portraits ; `decalee` : une colonne sur deux descend ; `vedette` : la première en grand ; `cartes` : horizontales. */
  mise?: 'grille' | 'decalee' | 'vedette' | 'cartes'
}>(), {
  mise: 'grille',
  defilement: null,
  hrefSuivant: null,
  erreur: false,
  hrefReessayer: undefined,
  titreVide: 'Aucun professionnel ici pour le moment',
  messageVide: 'Aucune vitrine à découvrir pour le moment.',
  hrefVide: CHEMIN_PROFESSIONNELS,
  libelleVide: 'Voir les professionnels',
  secours: () => [],
  appel: true,
})

const TEXTES = { erreur: 'Les vitrines ne s’affichent pas. Réessayez dans un instant.', reessayer: 'Réessayer', unite: 'vitrines' } as const

const GRILLES = {
  grille: 'grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-5 lg:grid-cols-4',
  decalee: 'grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 md:gap-y-12 md:pb-14',
  vedette: 'grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 lg:grid-cols-4',
  cartes: 'gap-x-8 gap-y-8 md:grid-cols-2',
} as const

const vedette = (index: number): boolean => props.mise === 'vedette' && index === 0
function place(index: number): string {
  if (vedette(index)) return 'col-span-2 lg:row-span-2'
  return props.mise === 'decalee' && index % 3 === 1 ? 'md:translate-y-14' : ''
}
</script>

<template>
  <div>
    <div v-if="erreur" role="alert" class="flex flex-col items-start gap-3 rounded-(--rayon-interne) border border-erreur p-4">
      <p class="m-0 font-semibold text-erreur">
        {{ TEXTES.erreur }}
      </p>
      <BsButton v-if="hrefReessayer" :to="hrefReessayer" variant="contour">
        {{ TEXTES.reessayer }}
      </BsButton>
    </div>

    <ExplorerEtatVide
      v-else-if="vitrines.length === 0"
      :titre="titreVide"
      :message="messageVide"
      :href="hrefVide"
      :libelle="libelleVide"
      :vitrines="secours"
      :appel="appel"
    />

    <template v-else>
      <ul class="m-0 grid list-none p-0" :class="GRILLES[mise]">
        <ExplorerCarteVitrine
          v-for="(vitrine, index) in vitrines"
          :key="vitrine.username"
          :vitrine="vitrine"
          :disposition="mise === 'cartes' ? 'horizontale' : 'portrait'"
          :grande="vedette(index)"
          :class="place(index)"
        />
      </ul>
      <ExplorerDefilement v-if="defilement" :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
    </template>
  </div>
</template>
