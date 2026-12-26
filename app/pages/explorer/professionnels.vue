<script setup lang="ts">
import { EXPLORER_CHEMIN, EXPLORER_SEUIL_INDEXATION } from '#shared/explorer'
import { hrefPageExplorer } from '~/utils/explorer-liste'
import { CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'
import { VUE_PAR_DEFAUT, VUES_PROFESSIONNELS, composerProfessionnels, estTriProfessionnels, grouperProfessionnels, lignesProfessionnels } from '~/utils/explorer-professionnels'
import type { LigneProfessionnel } from '~/utils/explorer-professionnels'
import { construireFilExplorer, libelleNombreProfessionnels } from '~/utils/explorer-seo'

// Professionnels : des portraits, en rangées de une, deux puis trois personnes, trois vues (par métier, par ville, de A à Z), défilement infini.
// Rendu serveur de la première page ; l'adresse (`?tri=`) décide de la vue. Hors de l'index tant que la liste est courte (règle commune).
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Les professionnels',
  chapo: 'Leur visage, leur métier, leur ville, et ce qu’ils proposent.',
  vues: 'Choisir une vue',
  unite: 'professionnels',
} as const

const route = useRoute()
const brut = Array.isArray(route.query.tri) ? route.query.tri[0] : route.query.tri
const tri = estTriProfessionnels(brut) ? brut : VUE_PAR_DEFAUT
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const donnees = await useExplorerProfessionnels(tri, page)
const defilement = useDefilementInfini<LigneProfessionnel>({
  initial: { items: lignesProfessionnels(donnees.value.vitrines, donnees.value.groupes), page: donnees.value.page, pages: donnees.value.pages, total: donnees.value.total },
  cle: (ligne) => ligne.vitrine.username,
  charger: async (numero, signal) => {
    const suite = await chargerPageProfessionnels(tri, numero, signal)
    return { items: lignesProfessionnels(suite.vitrines, suite.groupes), page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const groupes = computed(() => grouperProfessionnels(defilement.items, tri))
const passages = computed(() => composerProfessionnels(groupes.value))
/** Le titre d'un groupe dit déjà le métier ou la ville. */
const sauf = tri === 'metier' || tri === 'ville' ? tri : null
const idGroupe = (cle: string): string => `groupe-${groupes.value.findIndex((g) => g.cle === cle)}`
const classeTitre = 'm-0 mb-5 leading-tight font-medium tracking-[-0.015em] text-balance text-accent-texte'
const PLACES = { large: '', duo: 'md:grid-cols-2 md:gap-x-10 lg:gap-x-14', trio: 'md:grid-cols-3 md:gap-x-6 lg:gap-x-10' } as const
const hrefSuivant = donnees.value.page < donnees.value.pages ? hrefPageExplorer(CHEMIN_PROFESSIONNELS, { tri }, donnees.value.page + 1) : null
const fil = construireFilExplorer({ type: 'professionnels', fil: [], titre: TEXTES.titre, chemin: CHEMIN_PROFESSIONNELS })

useSeoExplorer({
  type: 'professionnels',
  libelle: TEXTES.titre,
  description: TEXTES.chapo,
  total: donnees.value.total,
  page: donnees.value.page,
  indexable: tri === VUE_PAR_DEFAUT && donnees.value.total >= EXPLORER_SEUIL_INDEXATION,
  vitrines: donnees.value.vitrines,
  fil,
})
</script>

<template>
  <ExplorerCadre libre>
    <div class="mx-auto w-full max-w-290 px-4 pt-6 md:px-6 md:pt-10">
      <ExplorerTetePage :titre="TEXTES.titre" :chapo="TEXTES.chapo" :fil="fil" serree />
    </div>

    <div class="sticky top-16 z-30 border-y border-bordure bg-fond/95 backdrop-blur-sm">
      <div class="mx-auto flex w-full max-w-290 flex-wrap items-center gap-3 px-4 py-2 md:px-6">
        <nav :aria-label="TEXTES.vues" class="-ml-3 flex">
          <NuxtLink
            v-for="vue in VUES_PROFESSIONNELS"
            :key="vue.tri"
            :to="`${EXPLORER_CHEMIN}/professionnels?tri=${vue.tri}`"
            :aria-current="vue.tri === tri ? 'true' : undefined"
            class="inline-flex min-h-(--cible-tactile) items-center px-3 font-semibold decoration-2 underline-offset-8 transition-colors"
            :class="vue.tri === tri ? 'text-encre underline decoration-accent' : 'text-texte-secondaire no-underline hover:text-encre'"
          >
            {{ vue.libelle }}
          </NuxtLink>
        </nav>
        <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
          {{ libelleNombreProfessionnels(donnees.total) }}
        </p>
      </div>
    </div>

    <div class="mx-auto w-full max-w-290 px-4 py-6 md:px-6 md:py-10">
      <ExplorerListeVitrines v-if="defilement.items.length === 0" :vitrines="[]" />
      <template v-else>
        <template v-for="passage in passages" :key="passage.type === 'groupe' ? passage.groupe.cle : passage.rangee.elements[0]?.cle">
          <div v-if="passage.type === 'reunis'" class="grid gap-y-12 pb-14 md:pb-20" :class="PLACES[passage.rangee.forme]">
            <section v-for="groupe in passage.rangee.elements" :key="groupe.cle" :aria-labelledby="idGroupe(groupe.cle)">
              <h2 :id="idGroupe(groupe.cle)" class="text-(length:--fs-20)" :class="classeTitre">
                {{ groupe.titre }}
              </h2>
              <ExplorerFichePortrait v-for="fiche in groupe.vitrines" :key="fiche.username" :fiche="fiche" :forme="passage.rangee.forme" :inverse="passage.rangee.inverse" :sauf="sauf" />
            </section>
          </div>
          <section v-else :aria-labelledby="idGroupe(passage.groupe.cle)">
            <h2 :id="idGroupe(passage.groupe.cle)" class="text-[clamp(1.75rem,4vw,3rem)]" :class="classeTitre">
              {{ passage.groupe.titre }}
            </h2>
            <div v-for="rangee in passage.rangees" :key="rangee.elements[0]?.username" class="grid gap-y-12 pb-14 md:pb-20" :class="PLACES[rangee.forme]">
              <ExplorerFichePortrait v-for="fiche in rangee.elements" :key="fiche.username" :fiche="fiche" :forme="rangee.forme" :inverse="rangee.inverse" :sauf="sauf" />
            </div>
          </section>
        </template>
        <ExplorerDefilement :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
      </template>
    </div>
  </ExplorerCadre>
</template>
