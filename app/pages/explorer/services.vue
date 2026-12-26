<script setup lang="ts">
import { EXPLORER_SEUIL_INDEXATION } from '#shared/explorer'
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { TRANCHES_BUDGET, estCleTranche, trancheDuService } from '~/utils/explorer-budget'
import { CHEMIN_SERVICES } from '~/utils/explorer-nav'
import { construireFilExplorer } from '~/utils/explorer-seo'
import {
  choixServices, composerCouverture, estFiltre, formeRayon, formuleLieu, hrefServicesFiltres, titreServicesFiltres, valeurLieu,
} from '~/utils/explorer-services'
import type { ChoixServices, FiltresServices } from '~/utils/explorer-services'

// Services, en deux visages. Sans filtre : un magazine (le service du jour, le budget, un rayon par domaine, les services gratuits, puis tout le
// catalogue). Avec un filtre (domaine, lieu, budget) : une planche de résultats. Mêmes données, rendues par le serveur, défilement infini.
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Ce que vous pouvez obtenir',
  chapo: 'Des services décrits par ce qu’ils livrent, avec leur prix de départ et leur durée.',
  catalogue: 'Tout le catalogue',
  catalogueAide: 'Du moins cher au plus cher. Les prix sont ceux que chaque professionnel affiche sur sa vitrine.',
  unite: 'services',
  vide: 'Aucun service ne réunit ces critères',
  videMessage: 'Retirez un filtre ci-dessus, ou repartez de l’ensemble des services.',
  tout: 'Voir tous les services',
} as const

/** Rayons montrés avant la rubrique « Votre budget », puis avant les services gratuits. */
const RAYONS_AVANT_BUDGET = 2
const RAYONS_AVANT_GRATUITS = 7

const route = useRoute()
const brut = Array.isArray(route.query.tranche) ? route.query.tranche[0] : route.query.tranche
const filtres: FiltresServices = {
  tranche: estCleTranche(brut) ? brut : undefined,
  domaine: filtreSlug(route.query.domaine),
  lieu: filtreSlug(route.query.lieu),
}
const filtree = estFiltre(filtres)
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const resultats = filtree ? (await useExplorerServicesFiltres(filtres, page)).value : null
const tous = filtree ? null : (await useExplorerServices(page)).value
const { data: reperes } = await useExplorerReperes()
const jour = useState('explorer-services-jour', () => new Date().toISOString())

const premiere = resultats ?? tous
const total = premiere?.total ?? 0
const pages = premiere?.pages ?? 1
const services = premiere?.services ?? []

/** Sans filtre, l'API donne les domaines (rayons) et les tranches ; les lieux viennent des lieux ouverts qui ont des vitrines. */
const choix = computed<ChoixServices>(() => {
  if (resultats) return resultats.choix
  const vides = choixServices([], {})
  const lieux = reperes.value.lieux.filter((lieu) => lieu.nombre > 0)
  return {
    domaines: (tous?.rayons ?? []).map(({ slug, libelle, nombre }) => ({ valeur: slug, libelle, nombre })),
    lieux: lieux.filter((lieu) => lieu.ville === null).flatMap((pays) => [
      { valeur: valeurLieu(pays.pays), libelle: pays.libelle, nombre: null, ville: false },
      ...lieux.filter((lieu) => lieu.ville !== null && lieu.pays === pays.pays).map((lieu) => ({ valeur: valeurLieu(lieu.pays, lieu.ville), libelle: lieu.libelle, nombre: null, ville: true })),
    ]),
    tranches: vides.tranches.map((t) => ({ ...t, nombre: tous?.tranches.find((lue) => lue.cle === t.valeur)?.nombre ?? null })),
  }
})

const couverture = computed(() => composerCouverture(tous?.rayons ?? [], new Date(jour.value)))
const gratuits = tous?.gratuits ?? []
const tranches = tous?.tranches ?? []
const premiereTranche = tranches.find((t) => t.nombre > 0)?.cle
const initiauxBudget = unParVitrine(services.filter((service) => premiereTranche !== undefined && trancheDuService(service) === premiereTranche))

const defilement = useDefilementInfini<CarteServiceExplorerDTO>({
  initial: { items: services, page, pages, total },
  cle: (service) => `${service.vitrine.username}/${service.slug}`,
  charger: async (numero, signal) => {
    const suite = filtree ? await chargerServicesFiltres(filtres, numero) : await chargerPageServices(numero, signal)
    return { items: suite.services, page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const hrefSuivant = page < pages ? hrefServicesFiltres(filtres, page + 1) : null

const titre = filtree ? titreServicesFiltres(filtres, choix.value) : TEXTES.titre
const actifs = computed(() => [
  ...(filtres.domaine ? [{ libelle: choix.value.domaines.find((c) => c.valeur === filtres.domaine)?.libelle ?? filtres.domaine, href: hrefServicesFiltres({ ...filtres, domaine: undefined }) }] : []),
  ...(filtres.lieu ? [{ libelle: formuleLieu(choix.value.lieux, filtres.lieu) ?? filtres.lieu, href: hrefServicesFiltres({ ...filtres, lieu: undefined }) }] : []),
  ...(filtres.tranche ? [{ libelle: `${TRANCHES_BUDGET.find((t) => t.cle === filtres.tranche)?.titre ?? ''} (XAF ou XOF)`, href: hrefServicesFiltres({ ...filtres, tranche: undefined }) }] : []),
])
const fil = construireFilExplorer({ type: 'services', fil: [], titre: 'Services', chemin: CHEMIN_SERVICES })

useSeoExplorer({
  type: 'services',
  libelle: 'Services',
  description: TEXTES.chapo,
  total,
  page,
  indexable: !filtree && total >= EXPLORER_SEUIL_INDEXATION,
  vitrines: [],
  fil,
})
</script>

<template>
  <ExplorerCadre libre>
    <div class="mx-auto w-full max-w-290 px-4 pt-6 md:px-6 md:pt-10">
      <ExplorerTetePage :titre="titre" :chapo="filtree ? null : TEXTES.chapo" :fil="fil" serree>
        <template v-if="filtree">
          <ExplorerFiltresActifs :filtres="actifs" :href-tout="actifs.length > 1 ? CHEMIN_SERVICES : undefined" :libelle-tout="TEXTES.tout" />
        </template>
      </ExplorerTetePage>
      <ExplorerServicesPhrase :choix="choix" :filtres="filtres" class="pb-10 md:pb-14" />
    </div>

    <template v-if="tous && page === 1">
      <ExplorerServicesUne v-if="couverture.une" :service="couverture.une" class="mb-8 md:mb-12" />
      <template v-for="(rayon, index) in couverture.rayons" :key="rayon.slug">
        <ExplorerServicesBudget v-if="index === RAYONS_AVANT_BUDGET" :tranches="tranches" :initiaux="initiauxBudget" />
        <ExplorerServicesGratuits v-if="index === RAYONS_AVANT_GRATUITS && gratuits.length > 0" :services="gratuits" />
        <ExplorerServicesRayon :rayon="rayon" :forme="formeRayon(index)" />
      </template>
      <ExplorerServicesBudget v-if="couverture.rayons.length <= RAYONS_AVANT_BUDGET" :tranches="tranches" :initiaux="initiauxBudget" />
      <ExplorerServicesGratuits v-if="couverture.rayons.length <= RAYONS_AVANT_GRATUITS && gratuits.length > 0" :services="gratuits" />
    </template>

    <div class="mx-auto w-full max-w-290 px-4 pb-16 md:px-6 md:pb-24">
      <ExplorerEtatVide
        v-if="defilement.items.length === 0"
        :titre="TEXTES.vide"
        :message="TEXTES.videMessage"
        :href="CHEMIN_SERVICES"
        :libelle="TEXTES.tout"
      />
      <template v-else>
        <ExplorerServicesPlanche v-if="filtree" :services="defilement.items" />
        <section v-else id="catalogue" class="scroll-mt-20 pt-14 md:pt-20" aria-labelledby="titre-catalogue">
          <ExplorerTitreRubrique id="titre-catalogue" :titre="TEXTES.catalogue" :aide="TEXTES.catalogueAide" />
          <ExplorerServicesRepertoire :services="defilement.items" />
        </section>
        <ExplorerDefilement :etat="defilement" :href-suivant="hrefSuivant" :unite="TEXTES.unite" />
      </template>
    </div>
  </ExplorerCadre>
</template>
