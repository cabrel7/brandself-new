<script setup lang="ts">
import type { CarteVitrineDTO, PageListeDTO } from '#shared/dto/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'
import type { EntreeListeExplorer } from '~/utils/explorer-liste'
import type { ElementFilExplorer } from '~/utils/explorer-seo'
import { libelleNombreProfessionnels } from '~/utils/explorer-seo'

// Corps commun des pages de catégorie, de pays et de ville : tête éditoriale (très grand titre, collage de portraits à droite sur
// grand écran), sous-niveaux en pastilles, grille de portraits à défilement infini. Lecture seule : tout ce qui s'affiche vient des
// props (le même tableau nourrit le JSON-LD).
const props = defineProps<{
  donnees: PageListeDTO
  fil: readonly ElementFilExplorer[]
  enfants: readonly EntreeListeExplorer[]
  titreEnfants: string
  vitrines: readonly CarteVitrineDTO[]
  defilement: EtatDefilement
  hrefSuivant: string | null
}>()

const NB_PORTRAITS_COLLAGE = 3
const avecPhoto = computed(() => props.donnees.vitrines.filter((vitrine) => vitrine.photo.url !== '').slice(0, NB_PORTRAITS_COLLAGE))
</script>

<template>
  <div>
    <div class="mx-auto w-full max-w-290 px-4 pt-6 md:px-6 md:pt-10">
      <ExplorerTetePage :titre="donnees.titre" :chapo="donnees.description" :fil="fil">
        <p class="m-0 text-(length:--fs-14) font-semibold text-accent-texte">
          {{ libelleNombreProfessionnels(donnees.total) }}
        </p>
        <template v-if="avecPhoto.length > 0" #visuel>
          <ul class="m-0 grid h-112 list-none grid-cols-2 grid-rows-2 gap-3 p-0" aria-hidden="true">
            <li v-for="(vitrine, index) in avecPhoto" :key="vitrine.username" class="m-0 overflow-hidden rounded-(--rayon-carte) bg-accent-doux" :class="index === 0 ? 'row-span-2' : ''">
              <ExplorerImage :media="vitrine.photo" sizes="25vw" class="size-full object-cover" />
            </li>
          </ul>
        </template>
      </ExplorerTetePage>

      <section v-if="enfants.length > 0" class="border-t border-bordure py-8" aria-labelledby="titre-enfants">
        <h2 id="titre-enfants" class="m-0 mb-4 text-(length:--fs-14) font-bold text-encre">
          {{ titreEnfants }}
        </h2>
        <ExplorerListeCategories :entrees="enfants" />
      </section>
    </div>

    <div class="mx-auto w-full max-w-290 px-4 py-10 md:px-6 md:py-14">
      <ExplorerListeVitrines :vitrines="vitrines" :defilement="defilement" :href-suivant="hrefSuivant" />
    </div>
  </div>
</template>
