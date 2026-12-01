<script setup lang="ts">
import type { Palette } from '#shared/palettes'
import { finaliserUsernameSaisie, formaterUsernameSaisie } from '#shared/schemas/username'
import type { EtatUsername } from '~/composables/useUsernameDisponible'

defineProps<{
  etat: EtatUsername
  erreur?: string
  desactive: boolean
}>()

const emit = defineEmits<{ soumettre: [] }>()

const username = defineModel<string>('username', { required: true })
const palette = defineModel<Palette>('palette', { required: true })

const { hote } = useAdressePublique('')
const racine = useTemplateRef<HTMLFormElement>('racine')

function saisir(valeur: string | number | undefined): void {
  username.value = formaterUsernameSaisie(String(valeur ?? ''))
}

// À la sortie du champ, un tiret laissé à la fin (« dr-cabrel- ») est retiré.
function terminerSaisie(): void {
  username.value = finaliserUsernameSaisie(username.value)
}

function focusErreur(): void {
  racine.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

defineExpose({ focusErreur })
</script>

<template>
  <form ref="racine" class="flex flex-col gap-8" novalidate @submit.prevent="emit('soumettre')">
    <UFormField label="Votre adresse" name="username" :error="erreur">
      <div class="flex items-stretch">
        <span
          class="flex shrink-0 items-center rounded-s-(--rayon-interne) border border-e-0 border-bordure bg-surface px-3 text-texte-secondaire"
        >
          {{ hote }}/
        </span>
        <!-- L'adresse se met en forme toute seule (espaces en tirets, minuscules, sans accents) : aucune erreur de format à afficher. -->
        <UInput
          :model-value="username"
          type="text"
          autocapitalize="none"
          autocomplete="off"
          spellcheck="false"
          :loading="etat === 'verification'"
          :disabled="desactive"
          class="min-w-0 flex-1"
          :ui="{ base: 'rounded-s-none font-semibold' }"
          @update:model-value="saisir"
          @blur="terminerSaisie"
        />
      </div>
      <template #help>
        <span aria-live="polite">
          <span v-if="etat === 'libre'" class="flex items-center gap-2 font-semibold text-accent-texte">
            <UIcon name="i-ph-check" class="size-5" aria-hidden="true" />
            Cette adresse est disponible
          </span>
          <span v-else-if="etat === 'verification'" class="text-texte-secondaire">Vérification de l’adresse…</span>
        </span>
      </template>
    </UFormField>

    <section aria-labelledby="titre-couleurs" class="flex flex-col gap-3">
      <h2 id="titre-couleurs" class="m-0 font-(family-name:--font-titre) text-(length:--fs-20) font-bold text-encre">
        Vos couleurs
      </h2>
      <PaletteChoice v-model="palette" labelledby="titre-couleurs" :disabled="desactive" />
    </section>
  </form>
</template>
