<script setup lang="ts">
import type { PageProfessionnelsExplorerDTO } from '#shared/dto/explorer'
import type { ExplorerTriProfessionnels } from '#shared/explorer'
import {
  composerProfessionnels, grouperProfessionnels, hrefProfessionnels, idGroupe, lignesProfessionnels, sommaireDomaines,
} from '~/utils/explorer-professionnels'
import type { FiltresProfessionnels, GroupeProfessionnels, LigneProfessionnel } from '~/utils/explorer-professionnels'

// Les professionnels, groupés par domaine, par ville ou par lettre : des portraits en rangées de une, deux puis trois personnes. Par domaine, le sommaire
// reste à portée pendant toute la lecture.
const props = defineProps<{ donnees: PageProfessionnelsExplorerDTO, filtres: FiltresProfessionnels, tri: ExplorerTriProfessionnels }>()

const TEXTES = { unite: 'professionnels' } as const
const { vitrines, groupes: cles, page, pages, total } = props.donnees
const defilement = useDefilementInfini<LigneProfessionnel>({
  initial: { items: lignesProfessionnels(vitrines, cles), page, pages, total },
  cle: (ligne) => ligne.vitrine.username,
  charger: async (numero, signal) => {
    const suite = await chargerPageDeListe<PageProfessionnelsExplorerDTO>(demandeProfessionnels(props.filtres, props.tri), numero, signal)
    return { items: lignesProfessionnels(suite.vitrines, suite.groupes), page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const hrefSuivant = page < pages ? hrefProfessionnels(props.filtres, props.tri, page + 1) : null

const groupes = computed(() => grouperProfessionnels(defilement.items, props.tri))
const passages = computed(() => composerProfessionnels(groupes.value))
const idDe = (groupe: GroupeProfessionnels): string => idGroupe(props.tri, groupe, groupes.value.findIndex(({ cle }) => cle === groupe.cle))
/** Un seul domaine choisi : le titre de la page le dit déjà, et il n'y a rien à sommer. */
const unSeulDomaine = props.filtres.domaine !== undefined
const sommaire = computed(() => (props.tri === 'domaine' && !unSeulDomaine ? sommaireDomaines(props.donnees.facettes.domaines, groupes.value, props.filtres) : []))

const classeTitre = computed(() => ['m-0 scroll-mt-14 leading-[1.08] font-medium tracking-[-0.02em] text-balance text-encre outline-none lg:scroll-mt-4', unSeulDomaine ? 'sr-only' : 'mb-5 md:mb-7'])
/** Trois personnes : côte à côte, et sur téléphone une rangée qui défile, la suivante dépassant du bord. */
const PLACES = {
  large: '',
  duo: 'gap-y-10 md:grid-cols-2 md:gap-x-8 lg:gap-x-10',
  trio: 'md:grid-cols-3 md:gap-x-6 lg:gap-x-8 max-md:-mx-4 max-md:flex max-md:snap-x max-md:scroll-px-4 max-md:gap-4 max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none] max-md:[&>*]:w-60 max-md:[&>*]:shrink-0 max-md:[&>*]:snap-start',
} as const
</script>

<template>
  <div :class="sommaire.length > 1 ? 'grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-[15rem_minmax(0,1fr)]' : ''">
    <ExplorerProfessionnelsSommaire v-if="sommaire.length > 1" :entrees="sommaire" />
    <div class="min-w-0">
      <template v-for="passage in passages" :key="passage.type === 'groupe' ? passage.groupe.cle : passage.rangee.elements[0]?.cle">
        <div v-if="passage.type === 'reunis'" class="grid pb-14 md:pb-20" :class="PLACES[passage.rangee.forme]">
          <section v-for="groupe in passage.rangee.elements" :key="groupe.cle" :aria-labelledby="idDe(groupe)">
            <h2 :id="idDe(groupe)" tabindex="-1" class="text-(length:--fs-24)" :class="classeTitre">
              {{ groupe.titre }}
            </h2>
            <ExplorerFichePortrait v-for="fiche in groupe.vitrines" :key="fiche.username" :fiche="fiche" :forme="passage.rangee.forme" :inverse="passage.rangee.inverse" :sans-ville="tri === 'ville'" />
          </section>
        </div>
        <section v-else :aria-labelledby="idDe(passage.groupe)">
          <h2 :id="idDe(passage.groupe)" tabindex="-1" class="text-[clamp(1.75rem,3.6vw,2.75rem)]" :class="classeTitre">
            {{ passage.groupe.titre }}
          </h2>
          <div v-for="rangee in passage.rangees" :key="rangee.elements[0]?.username" class="grid pb-12 md:pb-16" :class="PLACES[rangee.forme]">
            <ExplorerFichePortrait v-for="fiche in rangee.elements" :key="fiche.username" :fiche="fiche" :forme="rangee.forme" :inverse="rangee.inverse" :sans-ville="tri === 'ville'" />
          </div>
        </section>
      </template>
      <ExplorerDefilement :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
    </div>
  </div>
</template>
