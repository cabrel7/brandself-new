<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'

// Liste de vitrines d'Explorer : quatre états distincts (erreur, vide, 1, N), en cartes portrait ou horizontales, avec défilement infini sous la liste
// quand `defilement` est fourni (voir useDefilementInfini). Jamais de bouton ni de pagination à numéros.
withDefaults(defineProps<{
  vitrines: readonly CarteVitrineDTO[]
  defilement?: EtatDefilement | null
  hrefSuivant?: string | null
  /** Le chargement a échoué : message + lien pour réessayer (`hrefReessayer`). */
  erreur?: boolean
  hrefReessayer?: string
  messageVide?: string
  titreVide?: string
  /** Le bouton « Créer ma vitrine » de l'état vide. */
  appel?: boolean
  /** `grille` : portraits 3:4 (catégories, lieux) ; `cartes` : cartes horizontales (recherche). */
  mise?: 'grille' | 'cartes'
}>(), {
  mise: 'grille',
  defilement: null,
  hrefSuivant: null,
  erreur: false,
  hrefReessayer: undefined,
  messageVide: 'Aucune vitrine à découvrir pour le moment.',
  titreVide: 'Aucun professionnel ici pour le moment',
  appel: true,
})

const TEXTES = { erreur: 'Les vitrines ne s’affichent pas. Réessayez dans un instant.', reessayer: 'Réessayer', parcourir: 'Parcourir les catégories', unite: 'vitrines' } as const
const ANCRE_CATEGORIES = '/explorer#besoins'
</script>

<template>
  <div>
    <div v-if="erreur" role="alert" class="flex flex-col items-start gap-3 rounded-(--rayon-carte) border border-erreur p-4">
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
      :href-secondaire="ANCRE_CATEGORIES"
      :libelle-secondaire="TEXTES.parcourir"
      :appel="appel"
    />

    <template v-else>
      <ul
        class="m-0 grid list-none p-0"
        :class="mise === 'grille' ? 'grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-5 lg:grid-cols-4' : 'gap-3 md:grid-cols-2 md:gap-4'"
      >
        <ExplorerCarteVitrine v-for="vitrine in vitrines" :key="vitrine.username" :vitrine="vitrine" :disposition="mise === 'grille' ? 'portrait' : 'horizontale'" />
      </ul>
      <ExplorerDefilement v-if="defilement" :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
    </template>
  </div>
</template>
