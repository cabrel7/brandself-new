<script setup lang="ts">
import { EXPLORER_CHEMIN, EXPLORER_RECHERCHE_MAX, EXPLORER_RECHERCHE_MIN } from '#shared/explorer'

// Recherche d'Explorer : un vrai formulaire GET, qui fonctionne sans JavaScript (aucun gestionnaire, aucun état).
// Les filtres déjà choisis (catégorie, lieu) voyagent en champs cachés pour ne pas être perdus à la recherche suivante.
const props = withDefaults(defineProps<{
  valeur?: string
  categorie?: string
  pays?: string
  ville?: string
}>(), { valeur: '', categorie: undefined, pays: undefined, ville: undefined })

const TEXTES = {
  libelle: 'Décrivez ce dont vous avez besoin',
  exemple: 'Un métier, un service, un nom, une ville…',
  action: 'Rechercher',
} as const

const ACTION = `${EXPLORER_CHEMIN}/recherche`
const idChamp = useId()
const filtres = computed(() => [
  { name: 'categorie', value: props.categorie },
  { name: 'pays', value: props.pays },
  { name: 'ville', value: props.ville },
].filter((filtre) => filtre.value))
</script>

<template>
  <form method="get" :action="ACTION" role="search" class="flex w-full flex-col gap-2">
    <label :for="idChamp" class="text-(length:--fs-14) font-semibold text-texte-secondaire">{{ TEXTES.libelle }}</label>
    <div class="flex flex-col gap-2 sm:flex-row">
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
        class="min-h-(--hauteur-controle) min-w-0 flex-1 rounded-(--rayon-interne) border-2 border-encre bg-champ px-4 text-(length:--fs-16) text-encre placeholder:text-texte-secondaire"
      >
      <input v-for="filtre in filtres" :key="filtre.name" type="hidden" :name="filtre.name" :value="filtre.value">
      <BsButton type="submit" class="sm:shrink-0">
        {{ TEXTES.action }}
      </BsButton>
    </div>
  </form>
</template>
