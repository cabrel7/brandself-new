<script setup lang="ts">
import type { PropositionOnboardingDTO } from '#shared/dto'
import { ACCROCHES_PROPOSEES, SERVICES_PROPOSES } from '#shared/ia'
import { ACCROCHE_MAX, BIO_MAX } from '#shared/vitrine'
import type { EtatProposition, ErreursOnboarding } from '~/composables/useOnboarding'

const props = defineProps<{
  etat: EtatProposition
  proposition: PropositionOnboardingDTO | null
  /** Plus de 10 secondes d'attente : le message change. */
  attenteLongue: boolean
  /** Message de l'état `erreur` (suivi en échec, limite de demandes, réseau). */
  messageErreur: string
  erreurs: ErreursOnboarding
  desactive: boolean
}>()

const emit = defineEmits<{ reessayer: [] }>()

const accroche = defineModel<string>('accroche', { required: true })
const presentation = defineModel<string>('presentation', { required: true })
const services = defineModel<ServiceModifiable[]>('services', { required: true })

const nomGroupe = useId()
const racine = useTemplateRef<HTMLElement>('racine')
const ouverts = ref<boolean[]>([])

/** Un seul message à la fois : la première erreur dans l'ordre de l'écran (accroche, présentation, services). */
const erreurAffichee = computed<{ cle: keyof ErreursOnboarding, message: string } | null>(() => {
  if (props.erreurs.accroche) return { cle: 'accroche', message: props.erreurs.accroche }
  if (props.erreurs.presentation) return { cle: 'presentation', message: props.erreurs.presentation }
  for (let index = 0; index < services.value.length; index++) {
    for (const champ of CHAMPS_SERVICE) {
      const cle = cleErreurService(index, champ)
      const message = props.erreurs[cle]
      if (message) return { cle, message }
    }
  }
  return null
})

/** Chaque service modifiable est lu avec le service proposé qui lui correspond (même position). */
const lignesServices = computed(() =>
  services.value.flatMap((service, index) => {
    const propose = props.proposition?.services[index]
    return propose ? [{ service, propose, index }] : []
  }),
)

function erreurService(index: number): { champ: ChampServiceInscription, message: string } | null {
  for (const champ of CHAMPS_SERVICE) {
    if (erreurAffichee.value?.cle === cleErreurService(index, champ)) {
      return { champ, message: erreurAffichee.value.message }
    }
  }
  return null
}

// Le service en erreur s'ouvre : le champ à corriger est visible et reçoit le focus.
watch(erreurAffichee, () => {
  services.value.forEach((_, index) => {
    if (erreurService(index)) ouverts.value[index] = true
  })
})

function remplacerService(index: number, service: ServiceModifiable): void {
  services.value = services.value.map((courant, i) => (i === index ? service : courant))
}

function focusErreur(): void {
  racine.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

defineExpose({ focusErreur })
</script>

<template>
  <div ref="racine">
    <div v-if="etat === 'attente'" class="flex flex-col gap-6" aria-busy="true">
      <p role="status" aria-live="polite" class="m-0 font-semibold text-encre">
        {{ attenteLongue ? 'Encore un instant, nous relisons chaque phrase.' : 'Nous rédigeons votre proposition…' }}
      </p>
      <div class="flex flex-col gap-3" aria-hidden="true">
        <USkeleton v-for="n in ACCROCHES_PROPOSEES" :key="n" class="h-20 w-full" />
      </div>
      <USkeleton class="h-36 w-full" aria-hidden="true" />
      <div class="flex flex-col gap-3" aria-hidden="true">
        <USkeleton v-for="n in SERVICES_PROPOSES" :key="n" class="h-12 w-full" />
      </div>
    </div>

    <div v-else-if="etat === 'erreur'" class="flex flex-col items-start gap-4">
      <p role="alert" class="message-erreur">
        <UIcon name="i-ph-warning-circle" class="size-5 shrink-0" aria-hidden="true" />
        <span>{{ messageErreur }}</span>
      </p>
      <UButton label="Réessayer" variant="outline" color="neutral" size="lg" @click="emit('reessayer')" />
    </div>

    <div v-else-if="proposition" class="flex flex-col gap-8">
      <div class="flex flex-col gap-4">
        <fieldset class="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
          <legend class="mb-3 p-0 font-(family-name:--font-titre) text-(length:--fs-20) font-bold text-encre">
            Nos propositions d’accroche
          </legend>
          <label
            v-for="(texte, index) in proposition.accroches"
            :key="index"
            class="flex min-h-(--cible-tactile) cursor-pointer items-start gap-3 rounded-(--rayon) border border-bordure bg-champ p-4 transition-colors hover:border-texte-secondaire has-checked:border-accent has-checked:bg-accent-doux has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-70"
          >
            <input
              type="radio"
              :name="nomGroupe"
              :checked="accroche === texte"
              :disabled="desactive"
              class="mt-1 size-5 shrink-0 cursor-pointer accent-accent focus-visible:outline-none!"
              @change="accroche = texte"
            >
            <span class="font-(family-name:--font-titre) text-(length:--fs-20) leading-snug font-bold text-encre">{{ texte }}</span>
          </label>
        </fieldset>

        <UFormField
          label="Votre accroche"
          name="accroche"
          :error="erreurAffichee?.cle === 'accroche' ? erreurAffichee.message : undefined"
          help="Choisir une autre proposition remplace ce texte. Vous pouvez aussi l’écrire vous-même."
          :hint="`${accroche.length}/${ACCROCHE_MAX}`"
        >
          <UInput
            v-model="accroche"
            :maxlength="ACCROCHE_MAX"
            :disabled="desactive"
            class="w-full"
          />
        </UFormField>
      </div>

      <UFormField
        label="Votre présentation"
        name="presentation"
        :error="erreurAffichee?.cle === 'presentation' ? erreurAffichee.message : undefined"
      >
        <UTextarea
          v-model="presentation"
          :rows="8"
          :maxlength="BIO_MAX"
          :disabled="desactive"
          class="w-full"
        />
      </UFormField>

      <section aria-labelledby="titre-services" class="flex flex-col gap-3">
        <h2 id="titre-services" class="m-0 font-(family-name:--font-titre) text-(length:--fs-20) font-bold text-encre">
          Services proposés
        </h2>
        <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
          Ouvrez un service pour le modifier. L’interrupteur choisit ceux qui apparaissent sur votre vitrine.
        </p>
        <ul class="m-0 flex list-none flex-col border-t border-bordure p-0">
          <OnboardingCarteService
            v-for="ligne in lignesServices"
            :key="ligne.index"
            :model-value="ligne.service"
            :ouvert="ouverts[ligne.index] ?? false"
            :propose="ligne.propose"
            :index="ligne.index"
            :desactive="desactive"
            :erreur="erreurService(ligne.index)"
            @update:model-value="remplacerService(ligne.index, $event)"
            @update:ouvert="ouverts[ligne.index] = $event"
          />
        </ul>
      </section>
    </div>
  </div>
</template>
