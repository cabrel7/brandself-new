<script setup lang="ts">
import { useExplorerRail } from '~/composables/useExplorerRail'

// Rubrique en rail horizontal : titre, aide, lien facultatif, flèches (page active et contenu qui dépasse seulement), puis la rangée qui défile DANS la
// largeur de la page (même colonne que le titre), rognée à ses bords, sans barre de défilement visible (doigt, molette, clavier
// et flèches suffisent). Sur mobile la carte suivante dépasse : on voit qu'on peut défiler. Le contenu est une liste : les `li`
// viennent du slot.
defineProps<{ id: string, titre: string, aide?: string, label: string, ancre?: string }>()

const TEXTES = { precedent: 'Précédent', suivant: 'Suivant' } as const
const rail = ref<HTMLElement | null>(null)
const { actif: monte, peutReculer, peutAvancer, aller } = useExplorerRail(rail)
// Au doigt (téléphone), le rail se parcourt directement : les flèches n'apparaissent qu'à partir de 768 px.
// Tout est déjà visible : deux flèches mortes n'apporteraient rien.
const actif = computed(() => monte.value && (peutReculer.value || peutAvancer.value))
</script>

<template>
  <section :id="ancre" class="scroll-mt-20 py-14 md:py-20" :aria-labelledby="id">
    <div class="mx-auto w-full max-w-290 px-4 md:px-6">
      <ExplorerTitreRubrique :id="id" :titre="titre" :aide="aide">
        <slot name="lien" />
        <template v-if="actif">
          <button
            type="button"
            :disabled="!peutReculer"
            class="hidden size-11 place-items-center rounded-(--rayon-interne) border border-bordure bg-champ text-encre transition-colors md:inline-grid hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            @click="aller(-1)"
          >
            <UIcon name="i-ph-caret-left" class="size-5" aria-hidden="true" />
            <span class="sr-only">{{ TEXTES.precedent }}</span>
          </button>
          <button
            type="button"
            :disabled="!peutAvancer"
            class="hidden size-11 place-items-center rounded-(--rayon-interne) border border-bordure bg-champ text-encre transition-colors md:inline-grid hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            @click="aller(1)"
          >
            <UIcon name="i-ph-caret-right" class="size-5" aria-hidden="true" />
            <span class="sr-only">{{ TEXTES.suivant }}</span>
          </button>
        </template>
      </ExplorerTitreRubrique>
    </div>
    <div class="mx-auto w-full max-w-290 overflow-hidden px-4 md:px-6">
      <div
        ref="rail"
        role="region"
        tabindex="0"
        data-focus="interne"
        :aria-label="label"
        class="snap-x snap-proximity overflow-x-auto overscroll-x-contain pt-1 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <ul class="m-0 flex w-max list-none gap-3 p-0 md:gap-4">
          <slot />
        </ul>
      </div>
    </div>
  </section>
</template>
