<script setup lang="ts">
// « Apparaître dans Explorer » : l'interrupteur suit toujours la valeur du serveur (jamais d'affichage optimiste).
defineProps<{
  actif: boolean
  desactive: boolean
  enCours: boolean
  erreur: string
}>()

const emit = defineEmits<{ change: [actif: boolean] }>()
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex min-h-(--cible-tactile) items-center justify-between gap-3">
      <BsSwitch
        :model-value="actif"
        label="Apparaître dans Explorer"
        :disabled="desactive || enCours"
        @update:model-value="emit('change', $event)"
      />
      <UIcon v-if="enCours" name="i-ph-circle-notch" class="size-5 shrink-0 animate-spin text-texte-secondaire" aria-hidden="true" />
    </div>
    <p v-if="erreur" role="alert" class="message-erreur">
      <UIcon name="i-ph-warning-circle" class="size-5 shrink-0" aria-hidden="true" />
      <span>{{ erreur }}</span>
    </p>
  </div>
</template>
