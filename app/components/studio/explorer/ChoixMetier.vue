<script setup lang="ts">
import type { MetierExplorerDTO } from '#shared/dto'

const props = defineProps<{
  metier: MetierExplorerDTO | null
  requete: string
  resultats: MetierExplorerDTO[]
  enRecherche: boolean
  rechercheActive: boolean
  aucunResultat: boolean
  erreurRecherche: string
  enCours: boolean
  erreur: string
}>()

const emit = defineEmits<{
  saisir: [valeur: string]
  choisir: [metierId: string]
  annuler: []
}>()

const idTitre = useId()
const idChamp = useId()
const idListe = useId()
const idAide = useId()
const idOption = (id: string): string => `${idListe}-${id}`

const modification = ref(false)
const actif = ref(-1)
const champ = useTemplateRef<HTMLInputElement>('champ')
const boutonModifier = useTemplateRef<{ $el: HTMLElement }>('boutonModifier')

const saisieVisible = computed(() => props.metier === null || modification.value)
const listeOuverte = computed(() => saisieVisible.value && props.resultats.length > 0)
const idActif = computed(() => {
  const resultat = props.resultats[actif.value]
  return listeOuverte.value && resultat ? idOption(resultat.id) : undefined
})

// Une nouvelle liste repart sans option active ; un métier enregistré referme la saisie.
watch(() => props.resultats, () => { actif.value = -1 })
watch(() => props.metier?.id, async () => {
  if (!modification.value) return
  modification.value = false
  await nextTick()
  boutonModifier.value?.$el.focus()
})

async function ouvrirModification(): Promise<void> {
  modification.value = true
  await nextTick()
  champ.value?.focus()
}

function annuler(): void {
  modification.value = false
  emit('annuler')
  void nextTick(() => boutonModifier.value?.$el.focus())
}

function surTouche(evenement: KeyboardEvent): void {
  const total = props.resultats.length
  if (evenement.key === 'ArrowDown' && total > 0) {
    evenement.preventDefault()
    actif.value = (actif.value + 1) % total
  }
  else if (evenement.key === 'ArrowUp' && total > 0) {
    evenement.preventDefault()
    actif.value = actif.value <= 0 ? total - 1 : actif.value - 1
  }
  else if (evenement.key === 'Enter' && listeOuverte.value && actif.value >= 0) {
    evenement.preventDefault()
    const resultat = props.resultats[actif.value]
    if (resultat) emit('choisir', resultat.id)
  }
  else if (evenement.key === 'Escape') {
    if (props.metier) annuler()
    else emit('annuler')
  }
}
</script>

<template>
  <section :aria-labelledby="idTitre" class="flex flex-col gap-3">
    <h2 :id="idTitre" class="m-0 text-(length:--fs-20) font-bold text-encre">
      Métier dans Explorer
    </h2>
    <p :id="idAide" class="m-0 text-base text-texte-secondaire">
      Facultatif. Choisir votre métier dans la liste vous fait aussi apparaître dans les pages par catégorie.
    </p>

    <div v-if="metier && !modification" class="flex items-center justify-between gap-3">
      <div class="min-w-0">
        <p class="m-0 text-base font-semibold text-encre">
          {{ metier.libelle }}
        </p>
        <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
          {{ metier.chemin }}
        </p>
      </div>
      <UButton
        ref="boutonModifier"
        label="Modifier"
        variant="outline"
        color="neutral"
        size="lg"
        class="min-h-(--cible-tactile) shrink-0"
        :aria-label="`Modifier le métier : ${metier.libelle}`"
        @click="ouvrirModification"
      />
    </div>

    <div v-else class="flex flex-col gap-2">
      <label :for="idChamp" class="text-base font-semibold text-encre">Rechercher votre métier</label>
      <div class="relative">
        <input
          :id="idChamp"
          ref="champ"
          type="text"
          role="combobox"
          autocomplete="off"
          :value="requete"
          :aria-expanded="listeOuverte"
          :aria-controls="idListe"
          :aria-activedescendant="idActif"
          aria-autocomplete="list"
          :aria-describedby="idAide"
          :aria-invalid="Boolean(erreur) || undefined"
          :disabled="enCours"
          class="min-h-(--cible-tactile) w-full rounded-(--rayon) border border-bordure bg-fond px-4 text-base text-encre focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-encre disabled:opacity-60"
          @input="emit('saisir', ($event.target as HTMLInputElement).value)"
          @keydown="surTouche"
        >
        <ul
          v-show="listeOuverte"
          :id="idListe"
          role="listbox"
          aria-label="Métiers proposés"
          class="absolute inset-x-0 top-full z-10 m-0 mt-1 max-h-72 list-none overflow-auto rounded-(--rayon) border border-bordure bg-fond p-0"
        >
          <li
            v-for="(resultat, index) in resultats"
            :id="idOption(resultat.id)"
            :key="resultat.id"
            role="option"
            :aria-selected="index === actif"
            class="flex min-h-(--cible-tactile) cursor-pointer flex-col justify-center border-b border-bordure px-4 py-2 last:border-b-0"
            :class="index === actif ? 'bg-accent-doux' : 'hover:bg-surface'"
            @mousedown.prevent
            @click="emit('choisir', resultat.id)"
          >
            <span class="text-base text-encre">{{ resultat.libelle }}</span>
            <span class="text-(length:--fs-14) text-texte-secondaire">{{ resultat.chemin }}</span>
          </li>
        </ul>
      </div>

      <p v-if="enRecherche" class="m-0 text-(length:--fs-14) text-texte-secondaire" role="status">
        Recherche en cours…
      </p>
      <p v-else-if="aucunResultat" class="m-0 text-(length:--fs-14) text-texte-secondaire" role="status">
        Aucun métier ne correspond. Essayez un autre mot.
      </p>
      <p v-else-if="listeOuverte" class="sr-only" role="status">
        {{ resultats.length }} {{ resultats.length > 1 ? 'métiers proposés' : 'métier proposé' }}.
      </p>
      <p v-else-if="!rechercheActive && !metier" class="m-0 text-(length:--fs-14) text-texte-secondaire">
        Tapez au moins deux lettres.
      </p>

      <UButton
        v-if="metier"
        label="Annuler"
        variant="link"
        color="neutral"
        size="lg"
        class="min-h-(--cible-tactile) self-start"
        @click="annuler"
      />
    </div>

    <p v-if="erreurRecherche || erreur" role="alert" class="message-erreur">
      <UIcon name="i-ph-warning-circle" class="size-5 shrink-0" aria-hidden="true" />
      <span>{{ erreur || erreurRecherche }}</span>
    </p>
  </section>
</template>
