<script setup lang="ts">
import type { PrixPeriodeDTO } from '#shared/dto'
import { PERIODES_MOIS } from '#shared/plans'
import type { PeriodeMois } from '#shared/plans'

const props = defineProps<{
  prix: PrixPeriodeDTO[]
  devise: string
  /** Décimales de l'unité mineure de la devise (0 pour XAF). */
  exposant: number
  /** Moyen choisi : ses frais, s'ils sont à la charge du client, changent le prix affiché. */
  moyen?: string
  /** Légende du groupe : « Renouveler pour » ou « Choisir la durée ». */
  legende: string
  disabled?: boolean
  erreur?: string
}>()

const emit = defineEmits<{ choisir: [] }>()
const periode = defineModel<PeriodeMois>({ required: true })

const UI = {
  legend: 'mb-2 text-base font-semibold text-encre',
  item: 'w-full bg-champ has-data-[state=checked]:border-accent has-data-[state=checked]:bg-accent-doux',
  fieldset: 'gap-3',
}
const idErreur = useId()

// Les valeurs d'un groupe radio sont des textes : conversion explicite vers la durée en mois.
const valeur = computed({
  get: () => String(periode.value),
  set: (texte: string) => {
    const mois = PERIODES_MOIS.find((p) => String(p) === texte)
    if (mois !== undefined) {
      periode.value = mois
      emit('choisir')
    }
  },
})

const items = computed(() => props.prix.map((p) => ({
  value: String(p.periodeMois),
  label: libelleChoixPeriode(p.periodeMois),
  description: detailPeriode(p, props.devise, props.exposant, props.moyen),
})))
</script>

<template>
  <div class="flex flex-col gap-2" data-champ="periode">
    <URadioGroup
      v-model="valeur"
      :legend="legende"
      :items="items"
      variant="card"
      size="lg"
      :disabled="disabled"
      :ui="UI"
      :aria-describedby="erreur ? idErreur : undefined"
    />
    <p v-if="erreur" :id="idErreur" class="message-erreur">
      <UIcon name="i-ph-warning-circle" class="size-5 shrink-0" aria-hidden="true" />
      <span>{{ erreur }}</span>
    </p>
  </div>
</template>
