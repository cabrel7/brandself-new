<script setup lang="ts">
import { EXPLORER_SEUIL_INDEXATION } from '#shared/explorer'
import { serviceDetailHref } from '#shared/services'
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { TRANCHES_BUDGET, delaiService, estCleTranche, grouperServices, hrefServices, libelleSansPrix, prixAffiche } from '~/utils/explorer-budget'
import { hrefPageExplorer } from '~/utils/explorer-liste'
import { CHEMIN_SERVICES } from '~/utils/explorer-nav'
import { construireFilExplorer } from '~/utils/explorer-seo'

// Services : ce qu'un professionnel propose, avec un prix de départ, un délai et ce qui est inclus. Tranches de budget en tête,
// tableau Service / Inclus / Délai / Prix, défilement infini. Les prix sont ceux affichés sur chaque vitrine.
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Ce que vous pouvez obtenir',
  chapo: 'Des services décrits par ce qu’ils livrent, avec un prix de départ, un délai et ce qui est compris.',
  note: 'Choisissez une tranche de budget ; la liste se resserre. Les prix sont ceux que chaque professionnel affiche sur sa vitrine.',
  budget: 'Votre budget',
  unite: 'services',
  service: 'Service',
  inclus: 'Ce qui est inclus',
  delai: 'Délai',
  prix: 'Prix',
  depart: 'à partir de',
  monnaie: 'Le franc CFA d’Afrique centrale (XAF) et celui d’Afrique de l’Ouest (XOF) ont la même valeur : une tranche de budget s’applique aux deux.',
  vide: 'Aucun service dans cette tranche pour le moment',
  videMessage: 'Essayez une autre tranche, ou créez votre vitrine pour y publier vos services.',
  toutes: 'Voir tous les services',
} as const

const route = useRoute()
const brut = Array.isArray(route.query.tranche) ? route.query.tranche[0] : route.query.tranche
const tranche = estCleTranche(brut) ? brut : undefined
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const donnees = await useExplorerServices(tranche, page)
const defilement = useDefilementInfini<CarteServiceExplorerDTO>({
  initial: { items: donnees.value.services, page: donnees.value.page, pages: donnees.value.pages, total: donnees.value.total },
  cle: (service) => `${service.vitrine.username}/${service.slug}`,
  charger: async (numero, signal) => {
    const suite = await chargerPageServices(tranche, numero, signal)
    return { items: suite.services, page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const groupes = computed(() => grouperServices(defilement.items))
const nombreTranche = (cle: string): number | undefined => donnees.value.tranches.find((t) => t.cle === cle)?.nombre
const hrefSuivant = donnees.value.page < donnees.value.pages ? hrefPageExplorer(CHEMIN_SERVICES, { tranche }, donnees.value.page + 1) : null
const fil = construireFilExplorer({ type: 'services', fil: [], titre: 'Services', chemin: CHEMIN_SERVICES })

useSeoExplorer({
  type: 'services',
  libelle: 'Services',
  description: TEXTES.chapo,
  total: donnees.value.total,
  page: donnees.value.page,
  indexable: tranche === undefined && donnees.value.total >= EXPLORER_SEUIL_INDEXATION,
  vitrines: [],
  fil,
})

const classeColonnes = 'md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_7rem_11rem] md:gap-6'
</script>

<template>
  <ExplorerCadre libre>
    <div class="mx-auto w-full max-w-290 px-4 pt-6 md:px-6 md:pt-10">
      <ExplorerTetePage :titre="TEXTES.titre" :chapo="TEXTES.chapo" :note="TEXTES.note" :fil="fil" />

      <nav :aria-label="TEXTES.budget" class="mb-10">
        <p class="m-0 mb-2 text-(length:--fs-14) font-bold">
          {{ TEXTES.budget }}
        </p>
        <ul class="m-0 grid list-none overflow-hidden rounded-(--rayon-carte) border border-bordure p-0 md:grid-cols-3 md:divide-x md:divide-bordure">
          <li v-for="t in TRANCHES_BUDGET" :key="t.cle" class="m-0 border-b border-bordure last:border-b-0 md:border-b-0">
            <NuxtLink
              :to="tranche === t.cle ? hrefServices() : hrefServices(t.cle)"
              :aria-current="tranche === t.cle ? 'true' : undefined"
              class="flex min-h-20 flex-col justify-center gap-0.5 px-5 py-3 text-encre no-underline transition-colors hover:bg-surface"
              :class="tranche === t.cle ? 'bg-accent-doux' : ''"
            >
              <span class="font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-medium">{{ t.titre }}</span>
              <span class="text-(length:--fs-12) text-texte-secondaire">XAF ou XOF<template v-if="nombreTranche(t.cle) !== undefined"> · {{ nombreTranche(t.cle) }} {{ nombreTranche(t.cle) === 1 ? 'service' : 'services' }}</template></span>
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </div>

    <div class="mx-auto w-full max-w-290 px-4 pb-14 md:px-6">
      <ExplorerEtatVide
        v-if="defilement.items.length === 0"
        :titre="TEXTES.vide"
        :message="TEXTES.videMessage"
        :href-secondaire="hrefServices()"
        :libelle-secondaire="TEXTES.toutes"
        icone="i-ph-briefcase"
      />
      <template v-else>
        <section v-for="(groupe, index) in groupes" :key="`${groupe.cle}-${index}`" class="mb-12" :aria-labelledby="`tranche-${index}`">
          <h2 :id="`tranche-${index}`" class="m-0 mb-4 flex items-baseline gap-3 font-(family-name:--font-titre) text-[clamp(1.5rem,3vw,2.25rem)] leading-tight font-medium tracking-[-0.02em]">
            <span class="font-(family-name:--font-texte) text-(length:--fs-12) font-bold tracking-widest text-texte-secondaire">{{ String(index + 1).padStart(2, '0') }}</span>
            {{ groupe.titre }}
          </h2>
          <div class="hidden border-b border-bordure pb-2 text-(length:--fs-12) font-bold tracking-widest text-texte-secondaire uppercase md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_7rem_11rem] md:gap-6" aria-hidden="true">
            <span>{{ TEXTES.service }}</span>
            <span>{{ TEXTES.inclus }}</span>
            <span>{{ TEXTES.delai }}</span>
            <span class="text-right">{{ TEXTES.prix }}</span>
          </div>
          <ul class="m-0 list-none p-0">
            <li v-for="service in groupe.services" :key="`${service.vitrine.username}-${service.slug}`" class="group relative m-0 flex flex-col gap-2 border-b border-bordure py-4 transition-colors hover:bg-surface md:px-0" :class="classeColonnes">
              <div class="min-w-0">
                <NuxtLink :to="serviceDetailHref(service.vitrine.username, service.slug)" class="font-semibold text-encre no-underline after:absolute after:inset-0 after:content-['']">
                  {{ service.titre }}
                </NuxtLink>
                <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
                  {{ service.vitrine.nomAffiche }}{{ service.vitrine.ville ? ` · ${service.vitrine.ville}` : '' }}
                </p>
              </div>
              <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
                {{ service.inclus.join(', ') }}
              </p>
              <p class="m-0 text-(length:--fs-14)">
                {{ delaiService(service.dureeMin) }}
              </p>
              <p v-if="prixAffiche(service)" class="m-0 flex flex-col items-start md:items-end">
                <span class="text-(length:--fs-12) text-texte-secondaire">{{ TEXTES.depart }}</span>
                <span class="font-(family-name:--font-titre) text-(length:--fs-32) leading-none font-medium">
                  {{ prixAffiche(service)?.nombre }} <span class="font-(family-name:--font-texte) text-(length:--fs-12) font-bold">{{ prixAffiche(service)?.devise }}</span>
                </span>
              </p>
              <p v-else class="m-0 font-semibold md:text-right">
                {{ libelleSansPrix(service.tarif) }}
              </p>
            </li>
          </ul>
        </section>
        <ExplorerDefilement :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
        <p class="m-0 mt-8 text-(length:--fs-14) text-texte-secondaire">
          {{ TEXTES.monnaie }}
        </p>
      </template>
    </div>
  </ExplorerCadre>
</template>
