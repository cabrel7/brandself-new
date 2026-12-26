<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'
import { colonnesSansOrpheline, formeListe } from '~/utils/explorer-accueil'
import type { FormeListe } from '~/utils/explorer-accueil'
import { CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'

// Liste de vitrines d'Explorer : états distincts (erreur, vide, liste), avec défilement infini sous la liste quand `defilement` est fourni (voir
// useDefilementInfini). Jamais de bouton ni de pagination à numéros. Une mise en page par type de page ; en `decalee`, `vedette` et `egale`, la forme
// suit aussi le nombre de vitrines (une grande, deux colonnes, une grande et deux petites, grille) : jamais un trou à côté d'une carte seule.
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
  /** `grille` et `egale` : portraits ; `decalee` : une colonne sur deux descend ; `vedette` : la première en grand ; `cartes` : horizontales. */
  mise?: 'grille' | 'egale' | 'decalee' | 'vedette' | 'cartes'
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

/** Mises dont la forme suit le nombre de vitrines. */
const adaptee = computed(() => props.mise === 'decalee' || props.mise === 'vedette' || props.mise === 'egale')
/** Nombre de vitrines une fois toute la liste chargée : la forme ne change pas pendant le défilement. */
const nombre = computed(() => {
  const etat = props.defilement
  return etat ? etat.total - (etat.affiches - etat.items.length) : props.vitrines.length
})
const forme = computed<FormeListe>(() => {
  if (!adaptee.value) return 'grille'
  const selonNombre = formeListe(nombre.value)
  // Trois vitrines à égalité : trois colonnes, sans grande.
  return selonNombre === 'trio' && props.mise === 'egale' ? 'grille' : selonNombre
})
const enLarge = computed(() => forme.value === 'seule' || forme.value === 'duo')
const vedetteEnGrille = computed(() => forme.value === 'grille' && props.mise === 'vedette')
const grande = (index: number): boolean => index === 0 && (forme.value === 'trio' || vedetteEnGrille.value)

const COLONNES_TABLETTE = 3
/** La grande vedette prend deux colonnes sur deux rangées : trois places de plus. */
const cellules = computed(() => nombre.value + (vedetteEnGrille.value ? 3 : 0))
/** Colonnes sur grand écran, par préférence : avec une vedette, trois colonnes donneraient un portrait plus haut que l'écran. */
const PREFEREES = { grille: [4], cartes: [2], decalee: [3, 4, 5], egale: [4, 3, 5], vedette: [4, 5, 3] } as const
const colonnes = computed(() => colonnesSansOrpheline(cellules.value, PREFEREES[props.mise]))
const COLONNES_BUREAU: Readonly<Record<number, string>> = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5' }

const grille = computed(() => {
  if (forme.value === 'seule') return ''
  if (forme.value === 'duo') return 'gap-x-8 gap-y-8 md:grid-cols-2 lg:gap-x-12 lg:gap-y-12'
  if (forme.value === 'trio') return 'grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-[minmax(0,4fr)_minmax(0,3fr)_minmax(0,3fr)] md:items-end md:gap-x-6'
  if (props.mise === 'cartes') return 'gap-x-8 gap-y-8 md:grid-cols-2'
  if (props.mise === 'grille') return 'grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 md:gap-x-5 lg:grid-cols-4'
  return ['grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 md:gap-x-6 md:gap-y-12', props.mise === 'decalee' ? 'md:pb-14' : '', COLONNES_BUREAU[colonnes.value]]
})

/** Une carte qui resterait seule sur la dernière rangée devient une ligne : même largeur de photo, son texte à droite. */
const LIGNE_MOBILE = 'max-md:col-span-2 max-md:flex-row! max-md:items-center max-md:gap-4 max-md:[&>div:first-child]:w-[calc(50%-0.5rem)] max-md:[&>div:first-child]:shrink-0'
const LIGNE_TABLETTE = 'md:max-lg:col-span-3 md:max-lg:flex-row! md:max-lg:items-center md:max-lg:gap-6 md:max-lg:[&>div:first-child]:w-[calc((100%-3rem)/3)] md:max-lg:[&>div:first-child]:shrink-0'

/** Quinconce : la colonne du milieu descend (trois colonnes), une sur deux sinon. */
const descend = (index: number, largeur: number): boolean => (index % largeur) % 2 === 1

function place(index: number): string[] {
  if (forme.value === 'trio') return index === 0 ? ['max-md:col-span-2'] : []
  if (forme.value !== 'grille' || !adaptee.value) return []
  if (grande(index)) return ['col-span-2 md:row-span-2']
  const derniere = index === nombre.value - 1
  // Sur téléphone (deux colonnes), la grande occupe une rangée à elle seule.
  const seuleMobile = derniere && (nombre.value - (vedetteEnGrille.value ? 1 : 0)) % 2 === 1
  const seuleTablette = derniere && cellules.value % COLONNES_TABLETTE === 1
  const bas = props.mise === 'decalee'
    ? [descend(index, COLONNES_TABLETTE) ? 'md:max-lg:translate-y-14' : '', descend(index, colonnes.value) ? 'lg:translate-y-14' : '']
    : []
  return [...bas, seuleMobile ? LIGNE_MOBILE : '', seuleTablette ? LIGNE_TABLETTE : '']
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
      <ul class="m-0 grid list-none p-0" :class="grille">
        <template v-if="enLarge">
          <ExplorerCarteLarge v-for="vitrine in vitrines" :key="vitrine.username" :vitrine="vitrine" :taille="forme === 'seule' ? 'seule' : 'duo'" />
        </template>
        <template v-else>
          <ExplorerCarteVitrine
            v-for="(vitrine, index) in vitrines"
            :key="vitrine.username"
            :vitrine="vitrine"
            :disposition="mise === 'cartes' ? 'horizontale' : 'portrait'"
            :grande="grande(index)"
            :class="place(index)"
          />
        </template>
      </ul>
      <ExplorerDefilement v-if="defilement" :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
    </template>
  </div>
</template>
