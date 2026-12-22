<script setup lang="ts">
defineProps<{
  enCours: boolean
  erreur: string
}>()

const emit = defineEmits<{ compris: [] }>()

const idTitre = useId()
</script>

<template>
  <section :aria-labelledby="idTitre" class="flex flex-col items-start gap-3 rounded-(--rayon-carte) bg-accent-doux p-6 text-start">
    <h2 :id="idTitre" class="m-0 text-(length:--fs-20) leading-snug font-bold text-encre">
      Votre vitrine apparaît désormais dans Explorer.
    </h2>
    <p class="m-0 text-base text-encre">
      Vous pouvez vous en retirer à tout moment.
    </p>
    <p v-if="erreur" role="alert" class="message-erreur">
      <UIcon name="i-ph-warning-circle" class="size-5 shrink-0" aria-hidden="true" />
      <span>{{ erreur }}</span>
    </p>
    <div class="flex w-full flex-wrap gap-2">
      <UButton
        label="Gérer"
        to="/studio/explorer"
        size="lg"
        class="min-h-(--cible-tactile) justify-center"
      />
      <UButton
        label="Compris"
        variant="outline"
        color="neutral"
        size="lg"
        class="min-h-(--cible-tactile) justify-center"
        :loading="enCours"
        :disabled="enCours"
        @click="emit('compris')"
      />
    </div>
  </section>
</template>
