<script setup lang="ts">
import { EXPLORER_LIEU_PARTOUT, cheminLieu } from '#shared/explorer'
import type { FiltresRecherche } from '~/composables/useExplorer'
import type { ListePhrase } from '~/utils/explorer-filtres'
import { domainesProches, entreGuillemets, entreesCategories, hrefRecherche, lieuCherche, lieuDetecte, paysPourRecherche, titreRecherche } from '~/utils/explorer-liste'
import { CHEMIN_PROFESSIONNELS, CHEMIN_RECHERCHE } from '~/utils/explorer-nav'
import { libelleNombreProfessionnels } from '~/utils/explorer-seo'

// Résultats de recherche : toujours `noindex, follow` (une recherche n'est pas une page à référencer). Le lieu vient de l'adresse, ou de la saisie elle-même
// (« plombier Abidjan ») quand l'API le reconnaît ; dans les deux cas le titre le dit et une puce le retire.
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Rechercher un professionnel',
  chapo: 'Un métier, un service, un nom ou une ville : décrivez ce dont vous avez besoin.',
  titreConsigne: 'Que cherchez-vous ?',
  consigne: 'Écrivez au moins deux caractères : un métier, un service, un nom ou une ville.',
  titreAucun: 'Aucun professionnel trouvé',
  aucun: 'Aucune vitrine ne correspond pour le moment. Essayez un autre mot, ou faites connaissance avec les professionnels présents.',
  voirTous: 'Voir les professionnels',
  suggestion: 'Vouliez-vous dire',
  aucunSuggestion: 'Essayez ce mot ou un autre, ou faites connaissance avec les professionnels présents.',
  proches: 'Personne ne réunit tous ces mots. Voici les vitrines qui s’en approchent le plus.',
  partout: 'Chercher partout',
  filtrer: 'Filtrer',
  categories: 'Domaines proches',
  erreur: 'Les résultats ne s’affichent pas.',
} as const

/** Vitrines montrées quand la recherche ne donne rien. */
const SECOURS_MAX = 4
/** En dessous, la liste se lit d'un coup d'œil : la phrase pour la resserrer n'aiderait pas. */
const PHRASE_RESULTATS_MIN = 6

const route = useRoute()
const q = termeRechercheExplorer(route.query.q)
const categorie = filtreSlug(route.query.categorie)
const pays = filtreSlug(route.query.pays)
const ville = filtreSlug(route.query.ville)
const lieuPartout = filtreSlug(route.query.lieu) === EXPLORER_LIEU_PARTOUT ? EXPLORER_LIEU_PARTOUT : undefined
const page = pageDepuisQuery(route.query.page) ?? 1

const filtres: Omit<FiltresRecherche, 'page'> = { q, categorie, pays, ville, lieu: lieuPartout }
const [{ resultats, actif, erreur, enCours, refresh }, { data: reperes }] = await Promise.all([
  useExplorerRecherche({ ...filtres, page }),
  useExplorerReperes(),
])

const total = computed(() => resultats.value?.total ?? 0)
const ailleurs = computed(() => resultats.value?.ailleurs ?? [])

const detecte = computed(() => lieuDetecte(resultats.value?.filtresDetectes ?? {}))
const lieu = computed(() => detecte.value ?? lieuCherche(reperes.value.lieux, pays, ville))
/** Ce qui est cherché, sans le lieu écrit à côté ; vide si la saisie n'est qu'un lieu. Sans réponse de l'API, la saisie. */
const terme = computed(() => resultats.value?.terme ?? q)
const proches = computed(() => resultats.value?.resultatsProches === true)
const sansResultat = computed(() => resultats.value !== null && total.value === 0 && ailleurs.value.length === 0)
/** Le mot proposé reprend le lieu écrit dans la saisie (« mariage à Douala ») : la nouvelle recherche garde le même endroit. */
const suggestion = computed(() => {
  const mot = sansResultat.value ? resultats.value?.suggestion : undefined
  return mot ? { mot, href: hrefRecherche({ q: [mot, detecte.value?.formule].filter(Boolean).join(' '), pays, ville, lieu: lieuPartout }) } : null
})
const domaine = computed(() => (categorie === undefined ? null : [...reperes.value.domaines, ...(resultats.value?.categories ?? [])].find((c) => c.slug === categorie)?.libelle ?? categorie.replaceAll('-', ' ')))

/** « Résultats pour « avocat » à Abidjan » : le titre dit toute la recherche, lieu compris. */
const titre = computed(() => (actif ? titreRecherche({ terme: terme.value, lieu: lieu.value, proches: proches.value, sansResultat: sansResultat.value }) : TEXTES.titre))
/** Sans le lieu dans la saisie, et sans le relire : la recherche porte sur tous les pays. */
const hrefPartout = computed(() => hrefRecherche({ q: terme.value || q, categorie, lieu: EXPLORER_LIEU_PARTOUT }))
const actifs = computed(() => [
  ...(lieu.value ? [{ libelle: lieu.value.libelle, href: hrefPartout.value }] : []),
  ...(domaine.value ? [{ libelle: domaine.value, href: hrefRecherche({ ...filtres, categorie: undefined }) }] : []),
])

/** « Dans [tous les domaines] » : seulement quand il y a de quoi trier, ou un domaine à changer. La liste n'a que des domaines où il y a quelqu'un. */
const listes = computed<ListePhrase[]>(() => {
  if (!resultats.value || (categorie === undefined && total.value < PHRASE_RESULTATS_MIN)) return []
  const options = reperes.value.domaines.filter(({ nombre }) => nombre > 0).map(({ slug, libelle, nombre }) => ({ valeur: slug, libelle, nombre }))
  const inconnue = categorie !== undefined && domaine.value !== null && !options.some(({ valeur }) => valeur === categorie)
  return [{ nom: 'categorie', label: 'Domaine', defaut: 'tous les domaines', actuel: categorie, options: inconnue ? [{ valeur: categorie, libelle: domaine.value ?? '', nombre: 0 }, ...options] : options }]
})
const gardes = Object.fromEntries(Object.entries({ q, pays, ville, lieu: lieuPartout }).filter((entree): entree is [string, string] => entree[1] !== undefined))
const versHref = (valeurs: Record<string, string>): string => hrefRecherche({ ...filtres, categorie: valeurs.categorie })

const titreAilleurs = computed(() => {
  const qui = terme.value === '' ? 'Aucun professionnel' : `Aucun professionnel ${entreGuillemets(terme.value)}`
  return `${qui} ${lieu.value?.formule ?? 'à cet endroit'}. Ailleurs\u00a0:`
})
/** Page du lieu cherché, seulement s'il est ouvert et qu'il y a quelqu'un (un pays reconnu peut être fermé à Explorer). */
const pageDuLieu = computed(() => {
  const { ville: villeLue, pays: paysLu } = resultats.value?.filtresDetectes ?? {}
  const code = (villeLue?.pays ?? paysLu?.code ?? pays)?.toLowerCase()
  const slug = villeLue?.slug ?? ville
  const ouvert = reperes.value.lieux.find((l) => (code === undefined || l.pays.toLowerCase() === code) && (slug === undefined ? l.ville === null && code !== undefined : l.ville === slug))
  return ouvert && ouvert.nombre > 0 && lieu.value ? { href: cheminLieu(ouvert.pays, slug), libelle: `Tous les professionnels ${lieu.value.formule}` } : null
})
const voisins = computed(() => entreesCategories(domainesProches(resultats.value?.categories ?? [], terme.value, categorie)))
const secours = computed(() => reperes.value.vitrines.slice(0, SECOURS_MAX))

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
    <div class="mx-auto w-full max-w-290 px-4 pb-16 md:px-6 md:pt-10 md:pb-24" :class="actif ? 'pt-4' : 'pt-6'">
      <ExplorerTetePage :titre="titre" :chapo="actif ? null : TEXTES.chapo" :serree="!actif" :compacte="actif" :petite="actif">
        <ExplorerChampRecherche :valeur="q" :categorie="categorie" :pays="pays" :ville="ville" :lieux="ville ? [] : paysPourRecherche(reperes.lieux)" :sans-pays="detecte?.libelle" :compacte="actif" class="max-w-176" />
        <p v-if="proches" class="m-0 max-w-2xl text-encre">
          {{ TEXTES.proches }}
        </p>
        <div v-if="actif && !erreur && (total > 0 || actifs.length > 0)" class="flex flex-wrap items-center gap-x-3 gap-y-1 md:gap-x-5">
          <p v-if="total > 0" class="m-0 font-semibold text-encre">
            {{ libelleNombreProfessionnels(total) }}
          </p>
          <ExplorerFiltresActifs v-if="actifs.length > 0" :filtres="actifs" :href-tout="lieu ? hrefPartout : undefined" :libelle-tout="TEXTES.partout" :tout-double="actifs.length === 1" />
        </div>
        <ExplorerPhraseFiltre v-if="listes.length > 0" :listes="listes" :action="CHEMIN_RECHERCHE" :vers-href="versHref" :gardes="gardes" debut="Dans" :libelle-action="TEXTES.filtrer" />
      </ExplorerTetePage>

      <ExplorerErreurListe v-if="erreur" :message="TEXTES.erreur" :en-cours="enCours" @reessayer="refresh()" />

      <ExplorerRechercheResultats v-else-if="resultats && total > 0" :donnees="resultats" :filtres="filtres" />

      <section v-else-if="ailleurs.length > 0" aria-labelledby="titre-ailleurs">
        <h2 id="titre-ailleurs" class="m-0 max-w-3xl text-[clamp(1.25rem,3.4vw,2.25rem)] leading-[1.15] font-medium tracking-[-0.02em] text-balance text-encre">
          {{ titreAilleurs }}
        </h2>
        <ExplorerRechercheListeResultats :resultats="ailleurs" :nombre="ailleurs.length" niveau="h3" class="mt-4 md:mt-8" />
        <NuxtLink v-if="pageDuLieu" :to="pageDuLieu.href" class="mt-8 inline-flex min-h-(--cible-tactile) items-center font-semibold text-accent-texte underline underline-offset-4">
          {{ pageDuLieu.libelle }}
        </NuxtLink>
      </section>

      <ExplorerEtatVide
        v-else
        :titre="actif ? TEXTES.titreAucun : TEXTES.titreConsigne"
        :message="!actif ? TEXTES.consigne : suggestion ? TEXTES.aucunSuggestion : TEXTES.aucun"
        :href="CHEMIN_PROFESSIONNELS"
        :libelle="TEXTES.voirTous"
        :vitrines="secours"
        :appel="actif"
      >
        <template v-if="suggestion" #titre>
          {{ TEXTES.suggestion }}
          <NuxtLink :to="suggestion.href" class="inline-flex min-h-(--cible-tactile) items-center text-accent-texte underline decoration-2 underline-offset-4">{{ entreGuillemets(suggestion.mot) }}</NuxtLink>&nbsp;?
        </template>
      </ExplorerEtatVide>

      <section v-if="voisins.length > 0" class="mt-14 border-t border-encre pt-6" aria-labelledby="titre-suggestions">
        <h2 id="titre-suggestions" class="m-0 mb-2 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-texte-secondaire">
          {{ TEXTES.categories }}
        </h2>
        <ExplorerListeCategories :entrees="voisins" />
      </section>
    </div>
  </ExplorerCadre>
</template>
