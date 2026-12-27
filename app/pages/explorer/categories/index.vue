<script setup lang="ts">
import type { PageServicesExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_SEUIL_INDEXATION } from '#shared/explorer'
import { sansBarreFinale } from '#shared/seo'
import { illustrerDomaines } from '~/utils/explorer-accueil'
import { CHEMIN_DOMAINES } from '~/utils/explorer-nav'
import { construireFilExplorer, construireGrapheExplorer } from '~/utils/explorer-seo'

// Tous les domaines d'Explorer, avec une photo et des métiers réels. Rendu serveur, lecture seule.
const TEXTES = {
  titre: 'Tous les domaines',
  description: 'De la santé au bâtiment, du droit à la mode : choisissez un domaine, puis la personne qu’il vous faut.',
} as const

const { data: reperes, error, refresh } = await useExplorerReperes()
// Les photos et les métiers viennent des services : sans eux, la page garde ses liens et ses photos de repli.
const { donnees: services } = await useExplorerListeFiltrable<PageServicesExplorerDTO>(demandeServices({}), 1)

const domaines = computed(() => illustrerDomaines(reperes.value.domaines, services.value?.rayons ?? []))
const erreur = computed(() => Boolean(error.value))
const total = reperes.value.domaines.reduce((somme, domaine) => somme + domaine.nombre, 0)

// API en échec : 503, jamais 200 (même règle que l'accueil : un état d'erreur n'est pas gardé en cache).
if (import.meta.server && erreur.value) {
  const evenement = useRequestEvent()
  if (evenement) setResponseStatus(evenement, 503)
}

const fil = construireFilExplorer({ type: 'domaines', fil: [], titre: TEXTES.titre, chemin: CHEMIN_DOMAINES })
useSeoExplorer({
  type: 'domaines',
  libelle: TEXTES.titre,
  description: TEXTES.description,
  total,
  page: 1,
  indexable: total >= EXPLORER_SEUIL_INDEXATION,
  vitrines: [],
  // Le JSON-LD est posé ci-dessous : cette page liste des domaines, pas des vitrines.
  fil: null,
})
useSchemaOrg(construireGrapheExplorer({
  siteUrl: sansBarreFinale(useSiteConfig().url ?? ''),
  chemin: CHEMIN_DOMAINES,
  titre: TEXTES.titre,
  description: TEXTES.description,
  vitrines: [],
  liens: domaines.value,
  page: 1,
  fil,
}) as unknown as Parameters<typeof useSchemaOrg>[0])
</script>

<template>
  <ExplorerCadre libre>
    <ExplorerPageDomaines :titre="TEXTES.titre" :chapo="TEXTES.description" :fil="fil" :domaines="domaines" :erreur="erreur" @reessayer="refresh()" />
  </ExplorerCadre>
</template>
