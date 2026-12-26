<script setup lang="ts">
import type { ChoixFiltre, ChoixServices, FiltresServices } from '~/utils/explorer-services'
import { hrefServicesFiltres } from '~/utils/explorer-services'
import { estCleTranche } from '~/utils/explorer-budget'
import { CHEMIN_SERVICES } from '~/utils/explorer-nav'

// Les filtres en une phrase à compléter : « Je cherche [tous les domaines] [partout] [tous les budgets] ». Vrai formulaire GET à listes natives :
// il fonctionne sans JavaScript ; avec, l'adresse reste propre (aucun paramètre vide). Un choix qui ne donnerait rien est désactivé.
const props = defineProps<{ choix: ChoixServices, filtres: FiltresServices }>()

const TEXTES = {
  phrase: 'Je cherche',
  domaine: 'Domaine', tousDomaines: 'tous les domaines',
  lieu: 'Ville ou pays', partout: 'partout',
  budget: 'Budget, en XAF ou XOF', tousBudgets: 'tous les budgets',
  action: 'Voir les services',
} as const

const classeListe = 'max-w-full min-h-(--hauteur-controle) cursor-pointer appearance-none truncate rounded-none border-0 border-b-2 border-encre bg-transparent pr-8 font-(family-name:--font-titre) text-[clamp(1.375rem,2.2vw,1.75rem)] font-medium text-accent-texte [field-sizing:content] hover:border-accent max-md:w-full'

const vide = (choix: ChoixFiltre): boolean => choix.nombre === 0

async function envoyer(evenement: Event): Promise<void> {
  const lu = new FormData(evenement.currentTarget as HTMLFormElement)
  const valeur = (nom: string): string | undefined => {
    const brut = lu.get(nom)
    return typeof brut === 'string' && brut !== '' ? brut : undefined
  }
  const tranche = valeur('tranche')
  await navigateTo(hrefServicesFiltres({ domaine: valeur('domaine'), lieu: valeur('lieu'), tranche: estCleTranche(tranche) ? tranche : undefined }))
}

const listes = computed(() => [
  { nom: 'domaine', label: TEXTES.domaine, defaut: TEXTES.tousDomaines, actuel: props.filtres.domaine, options: props.choix.domaines.map((c) => ({ ...c, retrait: false })) },
  { nom: 'lieu', label: TEXTES.lieu, defaut: TEXTES.partout, actuel: props.filtres.lieu, options: props.choix.lieux.map((c) => ({ ...c, retrait: c.ville })) },
  { nom: 'tranche', label: TEXTES.budget, defaut: TEXTES.tousBudgets, actuel: props.filtres.tranche, options: props.choix.tranches.map((c) => ({ ...c, retrait: false })) },
])
const RETRAIT_VILLE = '\u00a0\u00a0\u00a0'
</script>

<template>
  <form method="get" :action="CHEMIN_SERVICES" class="flex flex-col gap-x-4 gap-y-2 md:flex-row md:flex-wrap md:items-center" @submit.prevent="envoyer">
    <span class="font-(family-name:--font-titre) text-[clamp(1.375rem,2.2vw,1.75rem)] font-medium text-encre">{{ TEXTES.phrase }}</span>
    <span v-for="liste in listes" :key="liste.nom" class="relative inline-flex max-w-full items-center">
      <label :for="`filtre-${liste.nom}`" class="sr-only">{{ liste.label }}</label>
      <select :id="`filtre-${liste.nom}`" :name="liste.nom" :class="classeListe">
        <option value="" :selected="liste.actuel === undefined">{{ liste.defaut }}</option>
        <option v-for="option in liste.options" :key="option.valeur" :value="option.valeur" :selected="option.valeur === liste.actuel" :disabled="vide(option)">{{ option.retrait ? RETRAIT_VILLE : '' }}{{ option.libelle }}</option>
      </select>
      <UIcon name="i-ph-caret-down" class="pointer-events-none absolute right-1 size-5 text-encre" aria-hidden="true" />
    </span>
    <BsButton type="submit" class="mt-3 md:mt-0">
      {{ TEXTES.action }}
    </BsButton>
  </form>
</template>
