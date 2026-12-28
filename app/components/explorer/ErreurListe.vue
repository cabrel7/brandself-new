<script setup lang="ts">
// Une liste n'a pas pu être lue (trop de demandes d'un coup, incident) : la page reste là, avec un nouvel essai. Rendue par le serveur, elle répond
// 503 et jamais 200 : ni le microcache ni un moteur ne gardent une page en échec.
defineProps<{ message: string, enCours: boolean }>()
const emit = defineEmits<{ reessayer: [] }>()

const HTTP_UNAVAILABLE = 503
const TEXTES = { aide: 'Beaucoup de demandes en même temps, sans doute. Attendez quelques secondes, puis réessayez.', reessayer: 'Réessayer' } as const

if (import.meta.server) {
  const evenement = useRequestEvent()
  if (evenement) setResponseStatus(evenement, HTTP_UNAVAILABLE)
}
</script>

<template>
  <div role="alert" class="flex flex-col items-start gap-4 border-l-4 border-erreur py-2 pl-6 md:pl-10">
    <p class="m-0 font-(family-name:--font-titre) text-[clamp(1.5rem,3.4vw,2.25rem)] leading-tight font-medium text-encre">
      {{ message }}
    </p>
    <p class="m-0 max-w-xl text-texte-secondaire">
      {{ TEXTES.aide }}
    </p>
    <BsButton :loading="enCours" @click="emit('reessayer')">
      {{ TEXTES.reessayer }}
    </BsButton>
  </div>
</template>
