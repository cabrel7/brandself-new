<script setup lang="ts">
import type { InstructionsInstallation } from '../utils/pwa-install'

// Étapes d'installation manuelle (iOS, Android sans invite native, ordinateur), partagées entre la feuille
// d'installation et la page Compte. Aucune logique : le contenu vient de instructionsInstallation().
defineProps<{ instructions: InstructionsInstallation }>()
</script>

<template>
  <div>
    <ol v-if="instructions.etapes.length > 0" role="list" class="m-0 list-none space-y-4 p-0">
      <li v-for="(etape, index) in instructions.etapes" :key="index" class="flex items-center gap-3">
        <span class="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-doux text-(length:--fs-14) font-bold text-accent-texte" aria-hidden="true">{{ index + 1 }}</span>
        <p class="m-0 min-w-0 flex-1 text-base text-encre">{{ etape.texte }}</p>
        <span class="flex size-10 shrink-0 items-center justify-center rounded-lg border border-bordure bg-champ">
          <UIcon :name="etape.icone" size="20" class="text-encre" aria-hidden="true" />
        </span>
      </li>
    </ol>
    <p v-if="instructions.remarque" class="m-0 text-(length:--fs-14) text-texte-secondaire" :class="{ 'mt-4': instructions.etapes.length > 0 }">
      {{ instructions.remarque }}
    </p>
  </div>
</template>
