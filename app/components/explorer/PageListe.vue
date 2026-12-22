<script setup lang="ts">
import type { CarteVitrineDTO, PageListeDTO } from '#shared/dto/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'
import type { EntreeListeExplorer } from '~/utils/explorer-liste'
import type { ElementFilExplorer } from '~/utils/explorer-seo'
import { libelleNombreProfessionnels } from '~/utils/explorer-seo'

// Corps commun des pages de catégorie, de pays et de ville : tête éditoriale, index typographique des sous-niveaux, liste de
// vitrines à défilement infini. Lecture seule : tout ce qui s'affiche vient des props (le même tableau nourrit le JSON-LD).
defineProps<{
  donnees: PageListeDTO
  fil: readonly ElementFilExplorer[]
  enfants: readonly EntreeListeExplorer[]
  titreEnfants: string
  vitrines: readonly CarteVitrineDTO[]
  defilement: EtatDefilement
  hrefSuivant: string | null
  /** Bande « Comment choisir » (catégories). */
  conseils?: boolean
}>()
</script>

<template>
  <div>
    <div class="mx-auto w-full max-w-290 px-4 pt-6 md:px-6 md:pt-10">
      <ExplorerTetePage :titre="donnees.titre" :chapo="donnees.description" :fil="fil">
        <p class="m-0 text-(length:--fs-14) font-semibold text-accent-texte">
          {{ libelleNombreProfessionnels(donnees.total) }}
        </p>
      </ExplorerTetePage>

      <section v-if="enfants.length > 0" class="border-t border-bordure py-10" aria-labelledby="titre-enfants">
        <h2 id="titre-enfants" class="m-0 mb-5 flex items-center gap-2.5 font-(family-name:--font-texte) text-(length:--fs-12) font-bold tracking-[0.1em] text-accent-texte uppercase">
          <span class="h-0.5 w-6 bg-current" aria-hidden="true" />
          {{ titreEnfants }}
        </h2>
        <ul class="m-0 flex list-none flex-wrap items-baseline gap-x-2 gap-y-1 p-0 font-(family-name:--font-titre) text-[clamp(1.5rem,3.6vw,2.75rem)] leading-[1.15] font-medium tracking-[-0.02em]">
          <li v-for="(entree, index) in enfants" :key="entree.href" class="m-0 flex items-baseline gap-2">
            <NuxtLink :to="entree.href" class="text-encre no-underline hover:text-accent-texte">
              {{ entree.libelle }}<sup v-if="entree.nombre" class="ml-0.5 font-(family-name:--font-texte) text-(length:--fs-12) font-bold text-accent-texte">{{ entree.nombre }}</sup>
            </NuxtLink>
            <span v-if="index < enfants.length - 1" class="text-bordure" aria-hidden="true">/</span>
          </li>
        </ul>
      </section>
    </div>

    <ExplorerCommentChoisir v-if="conseils" />

    <div class="mx-auto w-full max-w-290 px-4 py-10 md:px-6 md:py-14">
      <ExplorerListeVitrines :vitrines="vitrines" :defilement="defilement" :href-suivant="hrefSuivant" />
    </div>
  </div>
</template>
