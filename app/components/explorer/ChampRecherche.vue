<script setup lang="ts">
import { EXPLORER_CHEMIN, EXPLORER_RECHERCHE_MAX, EXPLORER_RECHERCHE_MIN } from '#shared/explorer'
import type { EntreeLieuRecherche } from '~/utils/explorer-liste'

// Recherche d'Explorer : un vrai formulaire GET, qui fonctionne sans JavaScript (aucun gestionnaire, aucun état).
// Les filtres déjà choisis (catégorie, ville) voyagent en champs cachés ; le pays est un sélecteur natif « Partout »
// quand la liste des pays est connue, sinon un champ caché.
const props = withDefaults(defineProps<{
  valeur?: string
  categorie?: string
  pays?: string
  ville?: string
  /** Pays proposés dans le sélecteur de lieu (vide : pas de sélecteur). */
  lieux?: readonly EntreeLieuRecherche[]
  /** Texte du choix sans pays : le lieu déjà écrit dans la saisie (« Abidjan »), sinon « Partout ». */
  sansPays?: string
  /** Sur le fond sombre du hero : couleurs de la bande sombre de la palette. */
  sombre?: boolean
  /** Recherche déjà faite : sur téléphone, tout tient sur une ligne (saisie, lieu, bouton à icône) et les résultats remontent. */
  compacte?: boolean
}>(), { valeur: '', categorie: undefined, pays: undefined, ville: undefined, lieux: () => [], sansPays: 'Partout', sombre: false, compacte: false })

const TEXTES = {
  libelle: 'Décrivez ce dont vous avez besoin',
  exemple: 'Métier, service, nom…',
  action: 'Explorer',
  lieu: 'Lieu',
} as const

const ACTION = `${EXPLORER_CHEMIN}/recherche`
const idChamp = useId()
const idLieu = useId()
const avecLieux = computed(() => props.lieux.length > 0)
const classes = computed(() => (props.sombre
  ? {
      formulaire: 'border-(--nuit-bordure-controle) bg-(--nuit-carte)',
      texte: 'text-(--sur-nuit) placeholder:text-(--sur-nuit-doux)',
      doux: 'text-(--sur-nuit-doux)',
      separation: 'border-(--nuit-bordure)',
      option: 'bg-(--nuit) text-(--sur-nuit)',
    }
  : {
      formulaire: 'border-(--bordure-controle) bg-champ shadow-md',
      texte: 'text-encre placeholder:text-texte-secondaire',
      doux: 'text-texte-secondaire',
      separation: 'border-bordure',
      option: '',
    }))
const filtres = computed(() => [
  { name: 'categorie', value: props.categorie },
  { name: 'ville', value: props.ville },
  ...(avecLieux.value ? [] : [{ name: 'pays', value: props.pays }]),
].filter((filtre) => filtre.value))
</script>

<template>
  <form
    method="get"
    :action="ACTION"
    role="search"
    class="flex w-full items-center rounded-(--rayon-carte) border lg:flex-nowrap lg:gap-0"
    :class="[classes.formulaire, compacte ? 'p-1 md:gap-2 md:p-2' : 'flex-wrap gap-2 p-2']"
  >
    <label :for="idChamp" class="sr-only">{{ TEXTES.libelle }}</label>
    <div class="flex min-h-(--hauteur-controle) min-w-0 items-center gap-3 px-3 lg:flex-1" :class="avecLieux && !compacte ? 'basis-full lg:basis-auto' : 'flex-1'">
      <UIcon name="i-ph-magnifying-glass" class="size-6 shrink-0" :class="[classes.doux, compacte ? 'max-md:hidden' : '']" aria-hidden="true" />
      <input
        :id="idChamp"
        type="search"
        name="q"
        :value="valeur"
        required
        :minlength="EXPLORER_RECHERCHE_MIN"
        :maxlength="EXPLORER_RECHERCHE_MAX"
        autocomplete="off"
        enterkeyhint="search"
        :placeholder="TEXTES.exemple"
        class="min-h-(--cible-tactile) min-w-0 flex-1 border-0 bg-transparent text-(length:--fs-16)"
        :class="classes.texte"
      >
    </div>
    <input v-for="filtre in filtres" :key="filtre.name" type="hidden" :name="filtre.name" :value="filtre.value">

    <div
      v-if="avecLieux"
      class="relative flex min-h-(--hauteur-controle) min-w-0 items-center gap-2 lg:flex-none lg:border-l"
      :class="[classes.separation, compacte ? 'w-26 flex-none border-l px-2 md:w-auto md:px-3' : 'flex-1 px-3']"
    >
      <label :for="idLieu" class="sr-only">{{ TEXTES.lieu }}</label>
      <UIcon name="i-ph-map-pin" class="size-5 shrink-0" :class="[sombre ? 'text-accent-doux' : 'text-accent', compacte ? 'max-md:hidden' : '']" aria-hidden="true" />
      <select
        :id="idLieu"
        name="pays"
        class="min-h-(--cible-tactile) w-full min-w-0 cursor-pointer appearance-none truncate border-0 bg-transparent text-(length:--fs-16) lg:w-auto lg:min-w-32"
        :class="[sombre ? 'text-(--sur-nuit)' : 'text-encre', compacte ? 'pr-5 md:min-w-32 md:pr-7' : 'pr-7']"
      >
        <option value="" :class="classes.option">
          {{ sansPays }}
        </option>
        <option v-for="lieu in lieux" :key="lieu.valeur" :value="lieu.valeur" :selected="lieu.valeur === pays" :class="classes.option">
          {{ lieu.libelle }}
        </option>
      </select>
      <UIcon name="i-ph-caret-down" class="pointer-events-none absolute size-4" :class="[classes.doux, compacte ? 'right-2 md:right-3' : 'right-3']" aria-hidden="true" />
    </div>

    <BsButton type="submit" class="shrink-0" :class="compacte ? 'max-md:min-h-12! max-md:w-12 max-md:px-0!' : ''">
      <UIcon v-if="compacte" name="i-ph-magnifying-glass" class="size-5 md:hidden" aria-hidden="true" />
      <span :class="compacte ? 'max-md:sr-only' : ''">{{ TEXTES.action }}</span>
      <UIcon name="i-ph-arrow-right" class="size-5" :class="compacte ? 'max-md:hidden' : ''" aria-hidden="true" />
    </BsButton>
  </form>
</template>
