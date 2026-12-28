<script setup lang="ts">
import type { CarteVitrineDTO, PageListeDTO } from '#shared/dto/explorer'
import { cheminLieu } from '#shared/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'
import { entreesLieux, hrefRecherche } from '~/utils/explorer-liste'
import type { ElementFilExplorer } from '~/utils/explorer-seo'
import { libelleNombreProfessionnels, localisationPays } from '~/utils/explorer-seo'

// Page d'une ville : son nom en géant, les métiers qu'on y trouve, les travaux qui en viennent, puis les personnes (portraits en quinconce).
const props = defineProps<{
  pays: string
  ville: string
  donnees: PageListeDTO
  fil: readonly ElementFilExplorer[]
  vitrines: readonly CarteVitrineDTO[]
  defilement: EtatDefilement
  hrefSuivant: string | null
}>()

const REALISATIONS_MIN = 3
const VOISINES_MAX = 8
const SECOURS_MAX = 4
const { data: reperes } = useExplorerReperes()

/** Métiers de toute la ville, comptés par l'API : le nombre n'apparaît qu'à partir de deux. */
const metiers = computed(() => (props.donnees.metiersPresents ?? []).map(({ libelle, nombre }) => ({
  libelle,
  nombre: nombre > 1 ? nombre : undefined,
  href: hrefRecherche({ q: libelle, pays: props.pays, ville: props.ville }),
})))
const lieuxPays = computed(() => reperes.value.lieux.filter((lieu) => lieu.pays.toLowerCase() === props.pays))
const paysLibelle = computed(() => props.donnees.fil[0]?.libelle ?? '')
/** « au Cameroun » */
const ouPays = computed(() => localisationPays(props.pays) ?? paysLibelle.value)
const paysAVitrines = computed(() => lieuxPays.value.some((lieu) => lieu.ville === null && lieu.nombre > 0))
const voisines = computed(() => entreesLieux(lieuxPays.value.filter((lieu) => lieu.ville !== null && lieu.slug !== props.ville && lieu.nombre > 0).slice(0, VOISINES_MAX)))
</script>

<template>
  <div class="mx-auto w-full max-w-290 px-4 pt-6 pb-16 md:px-6 md:pt-10 md:pb-24">
    <ExplorerTetePage :titre="donnees.titre" :fil="fil" geant serree>
      <p v-if="donnees.total > 0" class="m-0 text-(length:--fs-20) text-texte-secondaire">
        {{ libelleNombreProfessionnels(donnees.total) }}, {{ paysLibelle }}
      </p>
    </ExplorerTetePage>

    <ExplorerBientot
      v-if="donnees.total === 0"
      :titre="`Aucune vitrine à ${donnees.titre} pour le moment`"
      :message="paysAVitrines ? `Voyez les professionnels présents ailleurs ${ouPays}.` : 'Voyez les professionnels présents dans d’autres villes.'"
      :href="paysAVitrines ? cheminLieu(pays) : '/explorer/professionnels'"
      :libelle="paysAVitrines ? `Les professionnels ${ouPays}` : 'Voir les professionnels'"
      :voisins="voisines"
      :titre-voisins="`Ailleurs ${ouPays}`"
      :vitrines="reperes.vitrines.slice(0, SECOURS_MAX)"
    />

    <template v-else>
      <section v-if="metiers.length > 0" class="border-t border-encre pt-6 pb-12 md:pb-16" aria-labelledby="titre-metiers">
        <h2 id="titre-metiers" class="m-0 mb-2 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-texte-secondaire">
          Les métiers présents
        </h2>
        <!-- Colonnes fixes : le nombre de rangées ne dépend pas de la largeur des lettres, donc rien ne saute à l'arrivée des polices. -->
        <ExplorerListeCategories :entrees="metiers" class="grid! grid-cols-2 gap-x-4! md:grid-cols-3 lg:grid-cols-4" />
      </section>

      <section v-if="donnees.realisations.length >= REALISATIONS_MIN" class="pb-14 md:pb-20" aria-labelledby="titre-travaux">
        <h2 id="titre-travaux" class="m-0 mb-6 text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em] text-encre">
          Ce qui se fait à {{ donnees.titre }}
        </h2>
        <ExplorerRealisations :realisations="donnees.realisations" forme="bande" />
      </section>

      <section aria-labelledby="titre-personnes">
        <h2 id="titre-personnes" class="m-0 mb-6 text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em] text-encre">
          Qui contacter
        </h2>
        <ExplorerListeVitrines :vitrines="vitrines" mise="decalee" :defilement="defilement" :href-suivant="hrefSuivant" />
      </section>

      <section v-if="voisines.length > 0" class="mt-14 border-t border-encre pt-6" aria-labelledby="titre-voisines">
        <h2 id="titre-voisines" class="m-0 mb-2 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-texte-secondaire">
          Ailleurs {{ ouPays }}
        </h2>
        <ExplorerListeCategories :entrees="voisines" />
      </section>
    </template>
  </div>
</template>
