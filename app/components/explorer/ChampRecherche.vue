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
}>(), { valeur: '', categorie: undefined, pays: undefined, ville: undefined, lieux: () => [], sansPays: 'Partout', sombre: false })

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
    class="flex w-full flex-wrap items-center gap-2 rounded-(--rayon-carte) border p-2 lg:flex-nowrap lg:gap-0"
    :class="classes.formulaire"
  >
    <label :for="idChamp" class="sr-only">{{ TEXTES.libelle }}</label>
    <div class="flex min-h-(--hauteur-controle) min-w-0 items-center gap-3 px-3 lg:flex-1" :class="avecLieux ? 'basis-full lg:basis-auto' : 'flex-1'">
      <UIcon name="i-ph-magnifying-glass" class="size-6 shrink-0" :class="classes.doux" aria-hidden="true" />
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
      class="relative flex min-h-(--hauteur-controle) min-w-0 flex-1 items-center gap-2 px-3 lg:flex-none lg:border-l"
      :class="classes.separation"
    >
      <label :for="idLieu" class="sr-only">{{ TEXTES.lieu }}</label>
      <UIcon name="i-ph-map-pin" class="size-5 shrink-0" :class="sombre ? 'text-accent-doux' : 'text-accent'" aria-hidden="true" />
      <select
        :id="idLieu"
        name="pays"
        class="min-h-(--cible-tactile) w-full min-w-0 cursor-pointer appearance-none border-0 bg-transparent pr-7 text-(length:--fs-16) lg:w-auto lg:min-w-32"
        :class="sombre ? 'text-(--sur-nuit)' : 'text-encre'"
      >
        <option value="" :class="classes.option">
          {{ sansPays }}
        </option>
        <option v-for="lieu in lieux" :key="lieu.valeur" :value="lieu.valeur" :selected="lieu.valeur === pays" :class="classes.option">
          {{ lieu.libelle }}
        </option>
      </select>
      <UIcon name="i-ph-caret-down" class="pointer-events-none absolute right-3 size-4" :class="classes.doux" aria-hidden="true" />
    </div>

    <BsButton type="submit" class="shrink-0">
      {{ TEXTES.action }}
      <UIcon name="i-ph-arrow-right" class="size-5" aria-hidden="true" />
    </BsButton>
  </form>
</template>
