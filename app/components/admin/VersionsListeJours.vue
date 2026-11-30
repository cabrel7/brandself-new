<script setup lang="ts">
import {
  bornesLigneRappels,
  DEFINITIONS_LISTE_RAPPELS,
  indexLigneFautive,
  jourAAjouter,
  nouvelleLigneJour,
  raisonAjoutImpossible,
  raisonRetraitImpossible,
} from '~/utils/admin-versions'
import type { LigneJour, ListeRappels } from '~/utils/admin-versions'

// Liste de jours d'un calendrier de rappels : un champ par jour, ajout et retrait. Aucune règle métier ici : les
// bornes, l'ordre et les textes viennent de `~/utils/admin-versions` (même contrat que le schéma partagé).
const props = defineProps<{
  nom: ListeRappels
  /** Message de la liste (jamais répété sur chaque ligne) ; le champ fautif y est relié. */
  erreur: string
  desactive: boolean
}>()

const lignes = defineModel<LigneJour[]>({ required: true })

const racine = useTemplateRef<HTMLElement>('racine')
const annonce = ref('')

const definition = computed(() => DEFINITIONS_LISTE_RAPPELS[props.nom])
const libelleLigneBas = computed(() => definition.value.libelleLigne.toLowerCase())
const prochain = computed(() => jourAAjouter(lignes.value, props.nom))
const raisonAjout = computed(() => raisonAjoutImpossible(lignes.value, props.nom))
const raisonRetrait = computed(() => raisonRetraitImpossible(lignes.value, props.nom))
const ligneFautive = computed(() => indexLigneFautive(lignes.value, props.nom))
const idErreur = computed(() => `erreur-${props.nom}`)
const idRaisonAjout = computed(() => `raison-ajout-${props.nom}`)
const idRaisonRetrait = computed(() => `raison-retrait-${props.nom}`)

// Le message s'affiche sous la ligne fautive (Nuxt UI relie alors le champ : aria-invalid et aria-describedby) ; une
// faute de la liste entière (nombre de lignes) s'affiche sous la liste.
const erreurDeLigne = (position: number): string | false => (ligneFautive.value === position && props.erreur ? props.erreur : false)

async function focaliser(selecteur: string): Promise<void> {
  await nextTick()
  racine.value?.querySelector<HTMLElement>(selecteur)?.focus()
}

function majJours(id: number, jours: number | null | undefined): void {
  lignes.value = lignes.value.map((ligne) => (ligne.id === id ? { id, jours: jours ?? null } : ligne))
}

function retirer(position: number): void {
  const courante = lignes.value[position]
  if (!courante) return
  const restantes = lignes.value.filter((ligne) => ligne.id !== courante.id)
  lignes.value = restantes
  annonce.value = `Rappel retiré. ${restantes.length} ${restantes.length > 1 ? 'restants' : 'restant'}.`
  const voisine = restantes[position] ?? restantes[position - 1]
  void focaliser(voisine ? `[data-ligne="${voisine.id}"] input` : '[data-ajout]')
}

function ajouter(): void {
  if (prochain.value === null) return
  const nouvelle = nouvelleLigneJour(prochain.value)
  lignes.value = [...lignes.value, nouvelle]
  annonce.value = `Rappel ajouté. ${lignes.value.length} au total.`
  void focaliser(`[data-ligne="${nouvelle.id}"] input`)
}
</script>

<template>
  <fieldset ref="racine" class="m-0 flex min-w-0 flex-col gap-3 border-0 p-0" :disabled="desactive">
    <legend class="mb-1 p-0 text-base font-semibold text-encre">{{ definition.legende }}</legend>
    <p class="m-0 text-(length:--fs-14) text-texte-secondaire">{{ definition.aide }}</p>

    <ul v-if="lignes.length > 0" class="m-0 flex list-none flex-col gap-3 p-0">
      <li v-for="(ligne, position) in lignes" :key="ligne.id" :data-ligne="ligne.id">
        <UFormField :label="`${definition.libelleLigne} ${position + 1}`" :name="`${nom}.${position}`" :error="erreurDeLigne(position)">
          <div class="flex items-start gap-2">
            <UInputNumber
              :model-value="ligne.jours ?? undefined"
              :min="bornesLigneRappels(lignes, position, nom).min"
              :max="bornesLigneRappels(lignes, position, nom).max"
              size="lg"
              class="min-w-0 flex-1"
              :disabled="desactive"
              @update:model-value="(valeur: number | null | undefined) => majJours(ligne.id, valeur)"
            />
            <UButton
              color="neutral"
              variant="outline"
              size="lg"
              icon="i-ph-trash"
              class="min-h-(--cible-tactile) min-w-(--cible-tactile) justify-center"
              :aria-label="`Retirer le ${libelleLigneBas} ${position + 1}`"
              :aria-describedby="raisonRetrait ? idRaisonRetrait : undefined"
              :disabled="desactive || raisonRetrait !== ''"
              @click="retirer(position)"
            />
          </div>
        </UFormField>
      </li>
    </ul>
    <p v-else class="m-0 text-base text-texte-secondaire">{{ definition.vide }}</p>

    <p v-if="raisonRetrait && lignes.length > 0" :id="idRaisonRetrait" class="m-0 text-(length:--fs-14) text-texte-secondaire">{{ raisonRetrait }}</p>
    <p v-if="erreur && ligneFautive === null" :id="idErreur" role="alert" class="m-0 text-(length:--fs-14) text-error">{{ erreur }}</p>
    <p v-if="raisonAjout" :id="idRaisonAjout" class="m-0 text-(length:--fs-14) text-texte-secondaire">{{ raisonAjout }}</p>

    <UButton
      data-ajout
      color="neutral"
      variant="outline"
      size="lg"
      icon="i-ph-plus"
      class="min-h-(--cible-tactile) justify-center max-md:w-full md:self-start"
      :aria-describedby="raisonAjout ? idRaisonAjout : undefined"
      :disabled="desactive || prochain === null"
      @click="ajouter"
    >
      Ajouter un jour
    </UButton>
    <p class="sr-only" aria-live="polite">{{ annonce }}</p>
  </fieldset>
</template>
