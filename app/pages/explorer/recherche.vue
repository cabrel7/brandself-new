<script setup lang="ts">
import { entreesCategories, hrefPageExplorer, hrefRecherche, lieuCherche, paysPourRecherche } from '~/utils/explorer-liste'
import { libelleNombreProfessionnels } from '~/utils/explorer-seo'
import { EXPLORER_CHEMIN } from '#shared/explorer'

// Résultats de recherche : toujours `noindex, follow` (une recherche n'est pas une page à référencer).
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Rechercher un professionnel',
  titreResultats: 'Résultats pour',
  consigne: 'Écrivez au moins deux caractères : un métier, un service, un nom ou une ville.',
  aucun: 'Aucune vitrine ne correspond pour le moment. Essayez un autre mot, ou faites connaissance avec les professionnels présents.',
  aucunLieu: 'Personne ne correspond à cet endroit pour le moment. Beaucoup de professionnels se déplacent : cherchez partout.',
  partout: 'Chercher partout',
  categories: 'Domaines proches',
  titreAucun: 'Aucun professionnel trouvé',
  titreConsigne: 'Que cherchez-vous ?',
  chapo: 'Un métier, un service, un nom ou une ville : décrivez ce dont vous avez besoin.',
} as const

/** Vitrines montrées quand la recherche ne donne rien. */
const SECOURS_MAX = 4

const route = useRoute()
const q = termeRechercheExplorer(route.query.q)
const categorie = filtreSlug(route.query.categorie)
const pays = filtreSlug(route.query.pays)
const ville = filtreSlug(route.query.ville)
const page = pageDepuisQuery(route.query.page) ?? 1

const [{ resultats, actif, vide, erreur }, { data: reperes }] = await Promise.all([
  useExplorerRecherche({ q, categorie, pays, ville, page }),
  useExplorerReperes(),
])

const filtres = { q, categorie, pays, ville }
const liste = computed(() => (vide ? [] : resultats.value?.resultats ?? []))
const total = computed(() => (vide ? 0 : resultats.value?.total ?? 0))
const defilement = useDefilementInfini({
  initial: { items: liste.value, page: resultats.value?.page ?? page, pages: resultats.value?.pages ?? 1, total: total.value },
  cle: (vitrine) => vitrine.username,
  charger: async (numero, signal) => {
    const suite = await chargerPageRecherche(filtres, numero, signal)
    return { items: suite.resultats, page: suite.page, pages: suite.pages, total: suite.total }
  },
})
const hrefSuivant = resultats.value && resultats.value.page < resultats.value.pages
  ? hrefPageExplorer(`${EXPLORER_CHEMIN}/recherche`, filtres, resultats.value.page + 1)
  : null
const suggestions = computed(() => entreesCategories(resultats.value?.categories ?? []))
const lieu = computed(() => lieuCherche(reperes.value.lieux, pays, ville))
const domaine = computed(() => (categorie === undefined ? null : [...reperes.value.domaines, ...(resultats.value?.categories ?? [])].find((c) => c.slug === categorie)?.libelle ?? categorie.replaceAll('-', ' ')))
/** « Résultats pour « avocat » à Abidjan » : le titre dit toute la recherche, lieu compris. */
const titre = computed(() => (actif ? [`${TEXTES.titreResultats} «\u00a0${q}\u00a0»`, lieu.value?.formule].filter(Boolean).join(' ') : TEXTES.titre))
const actifs = computed(() => [
  ...(lieu.value ? [{ libelle: lieu.value.libelle, href: hrefRecherche({ q, categorie }) }] : []),
  ...(domaine.value ? [{ libelle: domaine.value, href: hrefRecherche({ q, pays, ville }) }] : []),
])
const hrefPartout = hrefRecherche({ q })
const filtree = pays !== undefined || ville !== undefined || categorie !== undefined
// Rien ici : « Chercher partout » n'est proposé en premier que si cela mène quelque part (jamais une seconde impasse).
const ailleurs = actif && filtree && !erreur && total.value === 0 ? await useExplorerRecherche({ q, page: 1 }) : null
const nombreAilleurs = ailleurs?.resultats.value?.total ?? 0
const secours = computed(() => reperes.value.vitrines.slice(0, SECOURS_MAX))
const titreVide = computed(() => (actif ? TEXTES.titreAucun : TEXTES.titreConsigne))
const messageVide = computed(() => (!actif ? TEXTES.consigne : nombreAilleurs > 0 ? TEXTES.aucunLieu : TEXTES.aucun))

useSeoExplorer({
  type: 'recherche',
  libelle: actif ? q : TEXTES.titre,
  description: null,
  total: total.value,
  page,
  indexable: false,
  vitrines: [],
  fil: null,
})
</script>

<template>
  <ExplorerCadre libre>
    <div class="mx-auto w-full max-w-290 px-4 pt-6 pb-16 md:px-6 md:pt-10 md:pb-24">
      <ExplorerTetePage :titre="titre" :chapo="actif ? null : TEXTES.chapo" serree>
        <ExplorerChampRecherche :valeur="q" :categorie="categorie" :pays="pays" :ville="ville" :lieux="ville ? [] : paysPourRecherche(reperes.lieux)" class="max-w-176" />
        <div v-if="actif" class="flex flex-wrap items-center gap-x-5 gap-y-2">
          <p v-if="!erreur && total > 0" class="m-0 font-semibold text-encre">
            {{ libelleNombreProfessionnels(total) }}
          </p>
          <ExplorerFiltresActifs v-if="filtree" :filtres="actifs" :href-tout="hrefPartout" :libelle-tout="TEXTES.partout" />
        </div>
      </ExplorerTetePage>

      <ExplorerListeVitrines
        :vitrines="defilement.items"
        mise="cartes"
        :defilement="defilement"
        :href-suivant="hrefSuivant"
        :erreur="erreur"
        :href-reessayer="hrefRecherche({ q, categorie, pays, ville }, page)"
        :titre-vide="titreVide"
        :message-vide="messageVide"
        :href-vide="nombreAilleurs > 0 ? hrefPartout : undefined"
        :libelle-vide="nombreAilleurs > 0 ? `${TEXTES.partout} (${libelleNombreProfessionnels(nombreAilleurs)})` : undefined"
        :secours="secours"
        :appel="actif"
      />

      <section v-if="suggestions.length > 0" class="mt-14 border-t border-encre pt-6" aria-labelledby="titre-suggestions">
        <h2 id="titre-suggestions" class="m-0 mb-2 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-texte-secondaire">
          {{ TEXTES.categories }}
        </h2>
        <ExplorerListeCategories :entrees="suggestions" />
      </section>
    </div>
  </ExplorerCadre>
</template>
