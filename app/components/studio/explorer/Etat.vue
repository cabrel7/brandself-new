<script setup lang="ts">
import type { StudioExplorerDTO } from '#shared/dto'
import { EXPLORER_CHEMIN_PROFESSIONNELS } from '#shared/explorer'
import type { EtatStudioExplorer } from '#shared/explorer'
import type { ActionManqueExplorer } from '~/composables/useStudioExplorer'

const props = defineProps<{
  explorer: StudioExplorerDTO
  etat: EtatStudioExplorer
  manques: ActionManqueExplorer[]
}>()

const { moi } = useMoi()
const idTitre = useId()

const jourPrevu = computed(() =>
  props.explorer.ouvertLe && moi.value ? formaterJourExplorer(props.explorer.ouvertLe, moi.value.fuseau) : '',
)

const titre = computed(() => {
  switch (props.etat) {
    case 'visible': return 'Votre vitrine apparaît dans Explorer'
    case 'prevue': return jourPrevu.value ? `Vous apparaîtrez le ${jourPrevu.value}` : 'Vous apparaîtrez bientôt dans Explorer'
    case 'en_attente': return 'En attente'
    case 'exclue': return 'Votre vitrine ne peut pas apparaître dans Explorer'
    default: return 'Vous n’apparaissez pas dans Explorer'
  }
})

const icone = computed(() => {
  switch (props.etat) {
    case 'visible': return 'i-ph-check-circle'
    case 'en_attente':
    case 'prevue': return 'i-ph-hourglass-medium'
    case 'exclue': return 'i-ph-prohibit'
    default: return 'i-ph-eye-slash'
  }
})
</script>

<template>
  <section :aria-labelledby="idTitre" class="flex flex-col gap-3 rounded-(--rayon-carte) bg-surface p-4" role="status">
    <h2 :id="idTitre" class="m-0 flex items-center gap-2 text-(length:--fs-20) font-bold text-encre">
      <UIcon :name="icone" class="size-6 shrink-0" aria-hidden="true" />
      <span>{{ titre }}</span>
    </h2>

    <template v-if="etat === 'visible'">
      <p class="m-0 text-base text-texte-secondaire">
        Les personnes qui explorent jesuis.pro peuvent vous trouver.
      </p>
      <UButton
        label="Voir ma fiche dans Explorer"
        :to="EXPLORER_CHEMIN_PROFESSIONNELS"
        variant="outline"
        color="neutral"
        size="lg"
        icon="i-ph-arrow-square-out"
        class="min-h-(--cible-tactile) self-start"
      />
    </template>

    <template v-else-if="etat === 'en_attente'">
      <p class="m-0 text-base text-texte-secondaire">
        Vous avez choisi d’apparaître. Il reste à faire :
      </p>
      <ul class="m-0 flex list-none flex-col p-0">
        <li v-for="manque in manques" :key="manque.libelle" class="border-t border-bordure first:border-t-0">
          <NuxtLink
            v-if="manque.to"
            :to="manque.to"
            class="flex min-h-(--cible-tactile) items-center justify-between gap-3 text-base text-encre no-underline hover:underline"
          >
            <span>{{ manque.libelle }}</span>
            <UIcon name="i-ph-caret-right" class="size-5 shrink-0 text-texte-secondaire" aria-hidden="true" />
          </NuxtLink>
          <p v-else class="m-0 flex min-h-(--cible-tactile) items-center text-base text-texte-secondaire">
            {{ manque.libelle }}
          </p>
        </li>
      </ul>
    </template>

    <p v-else-if="etat === 'exclue' && explorer.exclusion" class="m-0 text-base text-encre">
      {{ explorer.exclusion.motif }}
    </p>

    <p v-else-if="etat === 'prevue'" class="m-0 text-base text-texte-secondaire">
      Votre vitrine sera visible dès cette date.
    </p>

    <p v-else class="m-0 text-base text-texte-secondaire">
      Activez l’interrupteur pour que votre vitrine soit visible par ceux qui explorent jesuis.pro.
    </p>
  </section>
</template>
