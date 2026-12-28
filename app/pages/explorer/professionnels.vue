<script setup lang="ts">
import type { PageProfessionnelsExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_RECHERCHE_MAX, EXPLORER_RECHERCHE_MIN, EXPLORER_SEUIL_INDEXATION } from '#shared/explorer'
import { choixDepuisFacettes, filtresRetirables, lieuValide, listesDomaineEtLieu, titreFiltre } from '~/utils/explorer-filtres'
import { entreGuillemets } from '~/utils/explorer-liste'
import { CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'
import { VUE_PAR_DEFAUT, VUES_PROFESSIONNELS, estTriProfessionnels, hrefProfessionnels } from '~/utils/explorer-professionnels'
import type { FiltresProfessionnels } from '~/utils/explorer-professionnels'
import { construireFilExplorer, libelleNombreProfessionnels } from '~/utils/explorer-seo'

// Professionnels : les personnes d'abord, par domaine (vue par défaut), par ville ou de A à Z, avec une phrase pour resserrer la liste. Rendu serveur de
// la première page, défilement infini ensuite. Hors de l'index avec un filtre, une autre vue, ou tant que la liste est courte (règle commune).
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Les professionnels',
  chapo: 'Leur visage, leur métier, leur ville, et ce qu’ils proposent.',
  vues: 'Choisir une vue',
  action: 'Voir les professionnels',
  parNom: 'par nom',
  nom: 'Nom ou métier',
  chercher: 'Chercher ce nom',
  tous: 'Voir tous les professionnels',
  vide: 'Personne ne réunit ces critères',
  videMessage: 'Retirez un filtre ci-dessus, ou repartez de l’ensemble des professionnels.',
  erreur: 'Les professionnels ne s’affichent pas.',
} as const

const route = useRoute()
const brut = Array.isArray(route.query.tri) ? route.query.tri[0] : route.query.tri
const tri = estTriProfessionnels(brut) ? brut : VUE_PAR_DEFAUT
const saisie = termeRechercheExplorer(route.query.q)
const filtres: FiltresProfessionnels = {
  domaine: filtreSlug(route.query.domaine),
  lieu: lieuValide(filtreSlug(route.query.lieu)),
  // Sous deux caractères, l'API refuse le terme : il est ignoré.
  q: termeAssezLong(saisie) ? saisie : undefined,
}
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })
const filtree = Object.values(filtres).some((valeur) => valeur !== undefined)

const [{ donnees, erreur, enCours, reessayer }, { data: reperes }] = await Promise.all([
  useExplorerListeFiltrable<PageProfessionnelsExplorerDTO>(demandeProfessionnels(filtres, tri), page),
  useExplorerReperes(),
])

const choix = computed(() => choixDepuisFacettes(donnees.value?.facettes ?? reperes.value))
const listes = computed(() => listesDomaineEtLieu(choix.value, filtres))
const versHref = ({ domaine, lieu, q }: Record<string, string>): string => hrefProfessionnels({ domaine, lieu, q: q !== undefined && termeAssezLong(q) ? q : undefined }, tri)
const titre = computed(() => titreFiltre(filtres, choix.value, TEXTES.titre))
const actifs = computed(() => [
  ...filtresRetirables(filtres, choix.value, (reste) => hrefProfessionnels(reste, tri)),
  ...(filtres.q ? [{ libelle: entreGuillemets(filtres.q), href: hrefProfessionnels({ ...filtres, q: undefined }, tri) }] : []),
])
const total = donnees.value?.total ?? 0
const fil = construireFilExplorer({ type: 'professionnels', fil: [], titre: TEXTES.titre, chemin: CHEMIN_PROFESSIONNELS })

useSeoExplorer({
  type: 'professionnels',
  libelle: TEXTES.titre,
  description: TEXTES.chapo,
  total,
  page,
  indexable: !filtree && tri === VUE_PAR_DEFAUT && total >= EXPLORER_SEUIL_INDEXATION,
  vitrines: donnees.value?.vitrines ?? [],
  fil,
})
</script>

<template>
  <ExplorerCadre libre>
    <div class="mx-auto w-full max-w-290 px-4 pt-4 pb-16 md:px-6 md:pt-10 md:pb-24">
      <ExplorerTetePage :titre="titre" :chapo="filtree ? null : TEXTES.chapo" :fil="fil" compacte>
        <ExplorerFiltresActifs v-if="filtree" :filtres="actifs" :href-tout="actifs.length > 1 ? hrefProfessionnels({}, tri) : undefined" :libelle-tout="TEXTES.tous" />
      </ExplorerTetePage>

      <ExplorerPhraseFiltre :listes="listes" :action="CHEMIN_PROFESSIONNELS" :vers-href="versHref" :gardes="tri === VUE_PAR_DEFAUT ? {} : { tri }" :libelle-action="TEXTES.action">
        <span class="flex min-w-0 flex-1 basis-48 items-center gap-3 md:flex-none">
          <label for="filtre-nom" class="font-(family-name:--font-titre) text-[clamp(1.375rem,2.2vw,1.75rem)] font-medium whitespace-nowrap text-encre">{{ TEXTES.parNom }}<span class="sr-only"> : {{ TEXTES.nom }}</span></label>
          <span class="flex min-w-0 flex-1 items-center border-b-2 border-encre focus-within:border-accent">
            <input
              id="filtre-nom"
              type="search"
              name="q"
              :value="filtres.q"
              :minlength="EXPLORER_RECHERCHE_MIN"
              :maxlength="EXPLORER_RECHERCHE_MAX"
              enterkeyhint="search"
              class="min-h-(--cible-tactile) w-full min-w-0 rounded-none border-0 bg-transparent font-(family-name:--font-titre) text-(length:--fs-20) font-medium text-accent-texte md:min-h-(--hauteur-controle) md:w-52"
            >
            <button type="submit" class="grid size-11 shrink-0 cursor-pointer place-items-center border-0 bg-transparent text-encre hover:text-accent-texte">
              <UIcon name="i-ph-magnifying-glass" class="size-6" aria-hidden="true" />
              <span class="sr-only">{{ TEXTES.chercher }}</span>
            </button>
          </span>
        </span>
      </ExplorerPhraseFiltre>

      <div class="mt-3 mb-4 flex flex-wrap items-center justify-between gap-x-6 md:mt-6 md:mb-8">
        <nav :aria-label="TEXTES.vues" class="-ml-2 flex">
          <NuxtLink
            v-for="vue in VUES_PROFESSIONNELS"
            :key="vue.tri"
            :to="hrefProfessionnels(filtres, vue.tri)"
            :aria-current-value="vue.tri === tri ? 'true' : 'false'"
            class="inline-flex min-h-(--cible-tactile) items-center px-2 font-semibold decoration-2 underline-offset-8 transition-colors md:px-3"
            :class="vue.tri === tri ? 'text-encre underline decoration-accent' : 'text-texte-secondaire no-underline hover:text-encre'"
          >
            {{ vue.libelle }}
          </NuxtLink>
        </nav>
        <p v-if="donnees && donnees.total > 0" class="m-0 text-(length:--fs-14) text-texte-secondaire max-md:sr-only">
          {{ libelleNombreProfessionnels(donnees.total) }}
        </p>
      </div>

      <ExplorerErreurListe v-if="erreur || !donnees" :message="TEXTES.erreur" :en-cours="enCours" @reessayer="reessayer" />
      <ExplorerEtatVide v-else-if="donnees.total === 0" :titre="TEXTES.vide" :message="TEXTES.videMessage" :href="hrefProfessionnels({}, tri)" :libelle="TEXTES.tous" />
      <ExplorerProfessionnelsResultats v-else :donnees="donnees" :filtres="filtres" :tri="tri" />
    </div>
  </ExplorerCadre>
</template>
