<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'

// Liste de vitrines d'Explorer : quatre états distincts (erreur, vide, 1, N), en lignes, avec défilement infini sous la liste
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
}>(), {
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
      <ul class="m-0 list-none border-t border-bordure p-0">
        <ExplorerLigneProfessionnel v-for="vitrine in vitrines" :key="vitrine.username" :vitrine="vitrine" />
      </ul>
      <ExplorerDefilement v-if="defilement" :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
    </template>
  </div>
</template>
