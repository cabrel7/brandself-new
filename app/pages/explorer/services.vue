<script setup lang="ts">
import type { PageServicesExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_SEUIL_INDEXATION } from '#shared/explorer'
import { TRANCHES_BUDGET, estCleTranche } from '~/utils/explorer-budget'
import { choixDepuisFacettes, filtresRetirables, lieuValide, titreFiltre } from '~/utils/explorer-filtres'
import { CHEMIN_RECHERCHE, CHEMIN_SERVICES } from '~/utils/explorer-nav'
import { construireFilExplorer, libelleNombreServices } from '~/utils/explorer-seo'
import { VUE_TOUT, estFiltre, hrefPlancheServices, hrefServicesFiltres, listesServices } from '~/utils/explorer-services'
import type { FiltresServices } from '~/utils/explorer-services'

// Services, en deux visages. Page nue : une vue d'ensemble courte, renouvelée chaque jour. Avec un filtre, ou `?vue=tout` : une planche en défilement
// infini. Rendu serveur, lecture seule.
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Des services, avec leur prix',
  titreTout: 'Tous les services',
  chapo: 'Ce que chacun comprend, son prix de départ et sa durée.',
  description: 'Des services décrits par ce qu’ils livrent, avec leur prix de départ et leur durée.',
  sansDomaine: 'Les services',
  tout: 'Voir tous les services',
  action: 'Voir les services',
  parMot: 'ou cherchez par mot',
  erreur: 'Les services ne s’affichent pas.',
} as const

const route = useRoute()
const brut = Array.isArray(route.query.tranche) ? route.query.tranche[0] : route.query.tranche
const filtres: FiltresServices = {
  tranche: estCleTranche(brut) ? brut : undefined,
  domaine: filtreSlug(route.query.domaine),
  lieu: lieuValide(filtreSlug(route.query.lieu)),
}
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
const filtree = estFiltre(filtres)
const enPlanche = filtree || page > 1 || route.query.vue === VUE_TOUT

const [{ donnees, erreur, enCours, reessayer }, { data: reperes }] = await Promise.all([
  useExplorerListeFiltrable<PageServicesExplorerDTO>(demandeServices(filtres), page),
  useExplorerReperes(),
])

/** Sans réponse, la phrase garde les domaines et les lieux déjà connus : on peut encore choisir. */
const facettes = computed(() => donnees.value?.facettes ?? { domaines: reperes.value.domaines, lieux: reperes.value.lieux, tranches: [] })
const choix = computed(() => choixDepuisFacettes(facettes.value))
const listes = computed(() => listesServices(facettes.value, filtres))
const versHref = ({ domaine, lieu, tranche }: Record<string, string>): string => (enPlanche ? hrefPlancheServices : hrefServicesFiltres)({ domaine, lieu, tranche: estCleTranche(tranche) ? tranche : undefined })

const titre = computed(() => (filtree ? titreFiltre(filtres, choix.value, TEXTES.sansDomaine) : enPlanche ? TEXTES.titreTout : TEXTES.titre))
const actifs = computed(() => [
  ...filtresRetirables(filtres, choix.value, hrefPlancheServices),
  ...(filtres.tranche ? [{ libelle: `${TRANCHES_BUDGET.find((t) => t.cle === filtres.tranche)?.titre ?? ''} (XAF ou XOF)`, href: hrefPlancheServices({ ...filtres, tranche: undefined }) }] : []),
])
const total = donnees.value?.total ?? 0
const fil = construireFilExplorer({ type: 'services', fil: [], titre: 'Services', chemin: CHEMIN_SERVICES })

useSeoExplorer({
  type: 'services',
  libelle: 'Services',
  description: TEXTES.description,
  total,
  page,
  indexable: !enPlanche && total >= EXPLORER_SEUIL_INDEXATION,
  vitrines: [],
  fil,
})
</script>

<template>
  <ExplorerCadre libre>
    <div class="mx-auto w-full max-w-290 px-4 pt-4 md:px-6 md:pt-10">
      <ExplorerTetePage :titre="titre" :chapo="enPlanche ? null : TEXTES.chapo" :fil="fil" compacte>
        <div v-if="filtree" class="flex flex-wrap items-center gap-x-5 gap-y-2">
          <p v-if="donnees && donnees.total > 0" class="m-0 font-semibold text-encre">
            {{ libelleNombreServices(donnees.total) }}
          </p>
          <ExplorerFiltresActifs :filtres="actifs" :href-tout="actifs.length > 1 ? hrefPlancheServices({}) : undefined" :libelle-tout="TEXTES.tout" />
        </div>
      </ExplorerTetePage>
      <div class="pb-6 md:pb-12">
        <ExplorerPhraseFiltre :listes="listes" :action="CHEMIN_SERVICES" :vers-href="versHref" :gardes="enPlanche && !filtree ? { vue: VUE_TOUT } : {}" :libelle-action="TEXTES.action" />
        <NuxtLink :to="CHEMIN_RECHERCHE" class="inline-flex min-h-(--cible-tactile) items-center font-medium text-encre underline underline-offset-4">
          {{ TEXTES.parMot }}
        </NuxtLink>
      </div>
    </div>

    <div v-if="erreur || !donnees" class="mx-auto w-full max-w-290 px-4 pb-20 md:px-6">
      <ExplorerErreurListe :message="TEXTES.erreur" :en-cours="enCours" @reessayer="reessayer" />
    </div>
    <ExplorerServicesCouverture v-else-if="!enPlanche" :donnees="donnees" />
    <ExplorerServicesResultats v-else :donnees="donnees" :filtres="filtres" />
  </ExplorerCadre>
</template>
