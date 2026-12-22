<script setup lang="ts">
// Écran de fin d'inscription : le choix Explorer, branché sur le vrai interrupteur (valeur lue au serveur).
const {
  explorer, etat, enChargement, enErreur, refresh, interrupteurBloque, bascule, erreurBascule, basculer, marquerAvisVu,
} = useStudioExplorer()

// Cette carte EST l'information donnée au professionnel (l'état réel et l'interrupteur) : il n'a plus à revoir l'avis sur l'accueil du studio,
// où il prendrait la place de la prochaine étape.
watch(() => explorer.value?.avisAVoir, (aVoir) => {
  if (aVoir === true) void marquerAvisVu()
}, { immediate: true })

const idTitre = useId()
</script>

<template>
  <section :aria-labelledby="idTitre" class="flex w-full flex-col gap-3 rounded-(--rayon-carte) bg-surface p-4 text-start">
    <h2 :id="idTitre" class="m-0 text-(length:--fs-20) leading-snug font-bold text-encre">
      Explorer
    </h2>

    <div v-if="enChargement" aria-busy="true" aria-label="Chargement du choix Explorer">
      <USkeleton class="h-14 w-full" />
    </div>

    <div v-else-if="enErreur || !explorer" class="flex flex-col items-start gap-2">
      <p role="alert" class="message-erreur">
        <UIcon name="i-ph-warning-circle" class="size-5 shrink-0" aria-hidden="true" />
        <span>{{ MESSAGE_EXPLORER_CHARGEMENT }}</span>
      </p>
      <UButton
        label="Réessayer"
        variant="outline"
        color="neutral"
        size="lg"
        class="min-h-(--cible-tactile)"
        @click="() => refresh()"
      />
    </div>

    <template v-else>
      <StudioExplorerInterrupteur
        :actif="explorer.interrupteur"
        :desactive="interrupteurBloque"
        :en-cours="bascule"
        :erreur="erreurBascule"
        @change="basculer"
      />
      <p class="m-0 text-base text-texte-secondaire">
        {{ phraseCarteExplorer(etat) }}
      </p>
      <UButton
        v-if="etat === 'en_attente'"
        label="Voir ce qu’il reste à compléter"
        to="/studio/explorer"
        variant="link"
        color="neutral"
        size="lg"
        class="min-h-(--cible-tactile) self-start"
      />
    </template>
  </section>
</template>
