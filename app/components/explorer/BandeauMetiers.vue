<script setup lang="ts">
import { METIERS_BANDEAU } from '~/utils/explorer-besoins'

// Bandeau de métiers qui défile lentement sous le hero. Décoratif : la copie qui permet la boucle est masquée aux lecteurs
// d'écran. Mouvement réduit : le bandeau reste fixe et passe à la ligne.
const TEXTE_BANDEAU = 'Quelques métiers présents sur jesuis.pro'
</script>

<template>
  <div class="overflow-hidden border-y border-bordure bg-fond py-5" role="group" :aria-label="TEXTE_BANDEAU">
    <ul class="bandeau m-0 flex w-max list-none items-center p-0 motion-reduce:w-auto motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:gap-y-2">
      <template v-for="copie in 2" :key="copie">
        <li
          v-for="metier in METIERS_BANDEAU"
          :key="`${copie}-${metier}`"
          :aria-hidden="copie === 2 ? 'true' : undefined"
          :class="copie === 2 ? 'motion-reduce:hidden' : ''"
          class="m-0 flex shrink-0 items-center font-(family-name:--font-titre) text-[clamp(1.25rem,2.6vw,1.75rem)] font-medium text-encre"
        >
          <span class="mx-6">{{ metier }}</span>
          <span class="size-1.5 rounded-full bg-accent" aria-hidden="true" />
        </li>
      </template>
    </ul>
  </div>
</template>

<style scoped>
.bandeau {
  animation: defile 60s linear infinite;
}
.bandeau:hover {
  animation-play-state: paused;
}
@keyframes defile {
  to {
    transform: translateX(-50%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .bandeau {
    animation: none;
  }
}
</style>
