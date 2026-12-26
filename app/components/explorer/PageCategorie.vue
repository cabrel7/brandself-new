<script setup lang="ts">
import type { CarteRealisationExplorerDTO, CarteVitrineDTO, EnfantExplorerDTO, PageListeDTO } from '#shared/dto/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'
import { metierCorrespond } from '~/utils/explorer-accueil'
import { entreesCategories } from '~/utils/explorer-liste'
import type { ElementFilExplorer } from '~/utils/explorer-seo'

// Page d'une catégorie (domaine, catégorie ou métier) : les travaux d'abord, puis les personnes (la première en grand seulement si son métier est bien
// celui de la page, sinon toutes à égalité), puis les métiers du domaine ou les métiers voisins.
const props = defineProps<{
  donnees: PageListeDTO
  fil: readonly ElementFilExplorer[]
  vitrines: readonly CarteVitrineDTO[]
  realisations: readonly CarteRealisationExplorerDTO[]
  /** Autres enfants du même parent (métier) ou autres domaines ; tous, même sans vitrine. */
  voisins: readonly EnfantExplorerDTO[]
  defilement: EtatDefilement
  hrefSuivant: string | null
}>()

const REALISATIONS_MIN = 3
const SECOURS_MAX = 4
const { data: reperes } = useExplorerReperes()

const enfants = computed(() => entreesCategories(props.donnees.enfants))
const garnis = computed(() => entreesCategories(props.voisins.filter((voisin) => voisin.nombre > 0)))
const suite = computed(() => (enfants.value.length > 0
  ? { titre: 'Les métiers de ce domaine', entrees: enfants.value }
  : { titre: 'Métiers voisins', entrees: garnis.value }))
/** Le métier affiché de la première vitrine répond au titre de la page, ou à l'un de ses métiers pour un domaine. */
const enVedette = computed(() => {
  const metier = props.donnees.page === 1 ? props.vitrines[0]?.metier : undefined
  return metier !== undefined && [props.donnees.titre, ...props.donnees.enfants.map(({ libelle }) => libelle)].some((libelle) => metierCorrespond(metier, libelle))
})
const parent = computed(() => props.fil.filter((element) => !element.courant).at(-1))
</script>

<template>
  <div class="mx-auto w-full max-w-290 px-4 pt-6 pb-16 md:px-6 md:pt-10 md:pb-24">
    <ExplorerTetePage :titre="donnees.titre" :chapo="donnees.description" :fil="fil" serree />

    <ExplorerBientot
      v-if="donnees.total === 0"
      :titre="`Aucune vitrine dans « ${donnees.titre} » pour le moment`"
      message="Voyez du côté des métiers proches, ou parmi tous les professionnels."
      :href="parent && fil.length > 2 ? parent.chemin : '/explorer/professionnels'"
      :libelle="parent && fil.length > 2 ? `Explorer « ${parent.libelle} »` : 'Voir les professionnels'"
      :voisins="garnis"
      titre-voisins="Déjà présents, tout près"
      :vitrines="reperes.vitrines.slice(0, SECOURS_MAX)"
    />

    <template v-else>
      <section v-if="realisations.length >= REALISATIONS_MIN" class="pb-14 md:pb-20" aria-label="Réalisations">
        <ExplorerRealisations :realisations="realisations" forme="mosaique" prioritaire />
      </section>
      <section aria-labelledby="titre-personnes">
        <h2 id="titre-personnes" class="m-0 mb-6 text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em] text-encre md:mb-8">
          Les professionnels
        </h2>
        <ExplorerListeVitrines :vitrines="vitrines" :mise="enVedette ? 'vedette' : 'egale'" :defilement="defilement" :href-suivant="hrefSuivant" />
      </section>
    </template>

    <section v-if="suite.entrees.length > 0 && (donnees.total > 0 || enfants.length > 0)" class="mt-14 border-t border-encre pt-6" aria-labelledby="titre-enfants">
      <h2 id="titre-enfants" class="m-0 mb-2 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-texte-secondaire">
        {{ suite.titre }}
      </h2>
      <ExplorerListeCategories :entrees="suite.entrees" />
    </section>
  </div>
</template>
