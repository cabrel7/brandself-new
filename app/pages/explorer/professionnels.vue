<script setup lang="ts">
import { EXPLORER_CHEMIN, EXPLORER_SEUIL_INDEXATION } from '#shared/explorer'
import { hrefPageExplorer } from '~/utils/explorer-liste'
import { CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'
import { VUE_PAR_DEFAUT, VUES_PROFESSIONNELS, estTriProfessionnels, grouperProfessionnels, lignesProfessionnels } from '~/utils/explorer-professionnels'
import type { LigneProfessionnel } from '~/utils/explorer-professionnels'
import { construireFilExplorer, libelleNombreProfessionnels } from '~/utils/explorer-seo'

// Professionnels : trois vues (par métier, par ville, de A à Z), regroupées sous de grands titres, défilement infini.
// Rendu serveur de la première page ; l'adresse (`?tri=`) décide de la vue. Hors de l'index tant que la liste est courte (règle commune).
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Les professionnels',
  chapo: 'Celles et ceux qui ont publié leur vitrine. Parcourez-les par métier, par ville, ou de A à Z.',
  note: 'Pour chacun : son métier, sa ville et ce qu’il propose, sur sa vitrine.',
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
      <ExplorerTetePage :titre="TEXTES.titre" :chapo="TEXTES.chapo" :note="TEXTES.note" :fil="fil" />
    </div>

    <div class="sticky top-16 z-20 border-y border-bordure bg-fond/95 backdrop-blur-sm">
      <div class="mx-auto flex w-full max-w-290 flex-wrap items-center gap-3 px-4 py-2 md:px-6">
        <nav :aria-label="TEXTES.vues" class="flex rounded-full bg-surface p-1">
          <NuxtLink
            v-for="vue in VUES_PROFESSIONNELS"
            :key="vue.tri"
            :to="`${EXPLORER_CHEMIN}/professionnels?tri=${vue.tri}`"
            :aria-current="vue.tri === tri ? 'true' : undefined"
            class="inline-flex min-h-(--cible-tactile) items-center rounded-full px-4 text-(length:--fs-14) font-semibold no-underline transition-colors"
            :class="vue.tri === tri ? 'bg-encre text-fond' : 'text-texte-secondaire hover:text-encre'"
          >
            {{ vue.libelle }}
          </NuxtLink>
        </nav>
        <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
          {{ libelleNombreProfessionnels(donnees.total) }}
        </p>
      </div>
    </div>

    <div class="mx-auto w-full max-w-290 px-4 py-10 md:px-6 md:py-14">
      <ExplorerListeVitrines v-if="defilement.items.length === 0" :vitrines="[]" />
      <template v-else>
        <section v-for="(groupe, index) in groupes" :key="groupe.cle" class="mb-12 md:mb-16" :aria-labelledby="`groupe-${index}`">
          <h2 :id="`groupe-${index}`" class="m-0 mb-4 flex items-baseline gap-4 font-(family-name:--font-titre) text-[clamp(2rem,4.6vw,3.5rem)] leading-[1.05] font-medium tracking-[-0.02em]">
            <span class="font-(family-name:--font-texte) text-(length:--fs-12) font-bold tracking-widest text-texte-secondaire">{{ String(index + 1).padStart(2, '0') }}</span>
            {{ groupe.titre }}
          </h2>
          <ul class="m-0 list-none border-t border-bordure p-0">
            <ExplorerLigneProfessionnel v-for="vitrine in groupe.vitrines" :key="vitrine.username" :vitrine="vitrine" />
          </ul>
        </section>
        <ExplorerDefilement :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
      </template>
    </div>
  </ExplorerCadre>
</template>
