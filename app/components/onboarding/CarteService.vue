<script setup lang="ts">
import type { PropositionOnboardingDTO } from '#shared/dto'
import { formatDureeLongue, SERVICE_DESCRIPTION_MAX, SERVICE_TITRE_MAX } from '#shared/services'

/** Un service proposé : replié par défaut, interrupteur dans l'en-tête, champs modifiables à l'intérieur. */
const props = defineProps<{
  /** Service proposé par l'IA : donne le type (un service sur devis n'a pas de durée) et le nombre de séances. */
  propose: PropositionOnboardingDTO['services'][number]
  index: number
  desactive: boolean
  /** Seule erreur affichée à l'écran, si elle concerne ce service. */
  erreur: { champ: ChampServiceInscription, message: string } | null
}>()

const service = defineModel<ServiceModifiable>({ required: true })
const ouvert = defineModel<boolean>('ouvert', { default: false })

const id = useId()
const idPanneau = `${id}-panneau`

const sansDuree = computed(() => serviceSansDuree(props.propose))
const nom = computed(() => service.value.titre.trim() || `Service ${props.index + 1}`)
const meta = computed(() => metaServicePropose({ ...props.propose, dureeMin: service.value.dureeMin }))
const desactiveChamps = computed(() => props.desactive || !service.value.actif)
const itemsDuree = computed(() =>
  dureesDisponibles(service.value.dureeMin).map((valeur) => ({ label: formatDureeLongue(valeur), value: valeur })),
)

function erreurDe(champ: ChampServiceInscription): string | undefined {
  return props.erreur?.champ === champ ? props.erreur.message : undefined
}

function modifier(patch: Partial<ServiceModifiable>): void {
  service.value = { ...service.value, ...patch }
}
</script>

<template>
  <li class="border-b border-bordure">
    <div class="flex items-center gap-2">
      <button
        type="button"
        :aria-expanded="ouvert"
        :aria-controls="idPanneau"
        class="flex min-h-(--cible-tactile) min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-(--rayon) py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        @click="ouvert = !ouvert"
      >
        <span class="flex min-w-0 flex-1 flex-col gap-1" :class="{ 'opacity-60': !service.actif }">
          <span class="font-semibold wrap-break-word text-encre">{{ nom }}</span>
          <span class="text-(length:--fs-14) text-texte-secondaire">{{ meta }}</span>
        </span>
        <UIcon
          name="i-ph-caret-down"
          class="size-5 shrink-0 text-texte-secondaire transition-transform motion-reduce:transition-none"
          :class="{ 'rotate-180': ouvert }"
          aria-hidden="true"
        />
        <span class="sr-only">{{ ouvert ? 'Replier' : 'Modifier' }}</span>
      </button>
      <USwitch
        :model-value="service.actif"
        :disabled="desactive"
        :aria-label="`Proposer « ${nom} » sur votre vitrine`"
        class="min-h-(--cible-tactile) min-w-(--cible-tactile) shrink-0 justify-center"
        @update:model-value="modifier({ actif: $event })"
      />
    </div>

    <div v-if="ouvert" :id="idPanneau" class="flex flex-col gap-4 pb-5">
      <UFormField label="Titre" :name="cleErreurService(index, 'titre')" :error="erreurDe('titre')">
        <UInput
          :model-value="service.titre"
          :maxlength="SERVICE_TITRE_MAX"
          :disabled="desactiveChamps"
          class="w-full"
          @update:model-value="modifier({ titre: String($event) })"
        />
      </UFormField>

      <UFormField label="Description (facultative)" :name="cleErreurService(index, 'description')" :error="erreurDe('description')">
        <UTextarea
          :model-value="service.description"
          :rows="4"
          :maxlength="SERVICE_DESCRIPTION_MAX"
          :disabled="desactiveChamps"
          class="w-full"
          @update:model-value="modifier({ description: String($event) })"
        />
      </UFormField>

      <UFormField v-if="!sansDuree" label="Durée" :name="cleErreurService(index, 'dureeMin')" :error="erreurDe('dureeMin')">
        <USelect
          :model-value="service.dureeMin ?? undefined"
          :items="itemsDuree"
          :disabled="desactiveChamps"
          placeholder="Choisir une durée"
          class="w-full"
          @update:model-value="modifier({ dureeMin: $event })"
        />
      </UFormField>
    </div>
  </li>
</template>
