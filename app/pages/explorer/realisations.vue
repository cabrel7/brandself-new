<script setup lang="ts">
import type { PageRealisationsExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_SEUIL_INDEXATION } from '#shared/explorer'
import { choixDepuisFacettes, filtresRetirables, lieuValide, listesDomaineEtLieu, titreFiltre } from '~/utils/explorer-filtres'
import type { FiltresListeExplorer } from '~/utils/explorer-filtres'
import { CHEMIN_REALISATIONS } from '~/utils/explorer-nav'
import { hrefRealisations } from '~/utils/explorer-realisations'
import { construireFilExplorer, libelleNombreRealisations } from '~/utils/explorer-seo'

// Réalisations : le travail de tous les professionnels, en un mur d'images. Rendu serveur de la première page, défilement infini ensuite. Hors de l'index
// avec un filtre ou tant qu'il y en a trop peu (règle commune).
definePageMeta({ key: (route) => route.fullPath })

const TEXTES = {
  titre: 'Les réalisations',
  chapo: 'Ce que les professionnels ont fait, avant de vous dire ce qu’ils savent faire.',
  action: 'Voir les réalisations',
  toutes: 'Voir toutes les réalisations',
  vide: 'Aucune réalisation ne réunit ces critères',
  aucune: 'Aucune réalisation à montrer pour le moment',
  videMessage: 'Retirez un filtre ci-dessus, ou repartez de l’ensemble des réalisations.',
  erreur: 'Les réalisations ne s’affichent pas.',
} as const

const route = useRoute()
const filtres: FiltresListeExplorer = { domaine: filtreSlug(route.query.domaine), lieu: lieuValide(filtreSlug(route.query.lieu)) }
const filtree = filtres.domaine !== undefined || filtres.lieu !== undefined
const page = pageDepuisQuery(route.query.page)
if (page === null) throw createError({ statusCode: 404, statusMessage: 'Not Found', fatal: true })

const [{ donnees, erreur, enCours, reessayer }, { data: reperes }] = await Promise.all([
  useExplorerListeFiltrable<PageRealisationsExplorerDTO>(demandeRealisations(filtres), page),
  useExplorerReperes(),
])

const choix = computed(() => choixDepuisFacettes(donnees.value?.facettes ?? reperes.value))
const listes = computed(() => listesDomaineEtLieu(choix.value, filtres))
const versHref = ({ domaine, lieu }: Record<string, string>): string => hrefRealisations({ domaine, lieu })
const titre = computed(() => titreFiltre(filtres, choix.value, TEXTES.titre))
const actifs = computed(() => filtresRetirables(filtres, choix.value, hrefRealisations))
const total = donnees.value?.total ?? 0
const fil = construireFilExplorer({ type: 'realisations', fil: [], titre: TEXTES.titre, chemin: CHEMIN_REALISATIONS })

useSeoExplorer({
  type: 'realisations',
  libelle: TEXTES.titre,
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
    <div class="mx-auto w-full max-w-290 px-4 pt-4 pb-16 md:px-6 md:pt-10 md:pb-24">
      <ExplorerTetePage :titre="titre" :chapo="filtree ? null : TEXTES.chapo" :fil="fil" compacte>
        <div v-if="filtree" class="flex flex-wrap items-center gap-x-5 gap-y-2">
          <p v-if="donnees && donnees.total > 0" class="m-0 font-semibold text-encre">
            {{ libelleNombreRealisations(donnees.total) }}
          </p>
          <ExplorerFiltresActifs :filtres="actifs" :href-tout="actifs.length > 1 ? CHEMIN_REALISATIONS : undefined" :libelle-tout="TEXTES.toutes" />
        </div>
      </ExplorerTetePage>
      <ExplorerPhraseFiltre :listes="listes" :action="CHEMIN_REALISATIONS" :vers-href="versHref" debut="Montrez-moi" :libelle-action="TEXTES.action" class="pb-6 md:pb-12" />

      <ExplorerErreurListe v-if="erreur || !donnees" :message="TEXTES.erreur" :en-cours="enCours" @reessayer="reessayer" />
      <ExplorerEtatVide v-else-if="donnees.total === 0 && filtree" :titre="TEXTES.vide" :message="TEXTES.videMessage" :href="CHEMIN_REALISATIONS" :libelle="TEXTES.toutes" />
      <ExplorerEtatVide v-else-if="donnees.total === 0" :titre="TEXTES.aucune" message="Faites connaissance avec les professionnels présents." href="/explorer/professionnels" libelle="Voir les professionnels" :vitrines="reperes.vitrines" />
      <ExplorerRealisationsResultats v-else :donnees="donnees" :filtres="filtres" />
    </div>
  </ExplorerCadre>
</template>
