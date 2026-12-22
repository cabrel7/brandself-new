<script setup lang="ts">
definePageMeta({ layout: 'studio' })
useSeoMeta({ title: 'Explorer' })

const {
  explorer, etat, enChargement, enErreur, refresh, manques, interrupteurBloque,
  bascule, erreurBascule, basculer,
  requete, resultats, rechercheEnCours, erreurRecherche, rechercheActive, aucunResultat, saisir, reinitialiserRecherche,
  metierEnCours, erreurMetier, choisirMetier,
} = useStudioExplorer()
</script>

<template>
  <div>
    <StudioRetour to="/studio" label="Vitrine" />

    <div v-if="enChargement" class="mt-4 flex flex-col gap-6" aria-busy="true" aria-label="Chargement des réglages Explorer">
      <USkeleton class="h-10 w-48" />
      <USkeleton class="h-14 w-full" />
      <USkeleton class="h-32 w-full" />
    </div>

    <UEmpty
      v-else-if="enErreur || !explorer || !etat"
      icon="i-ph-warning-circle"
      title="Explorer ne s’affiche pas"
      :description="MESSAGE_EXPLORER_CHARGEMENT"
      :as="{ title: 'h1' }"
      :actions="[{ label: 'Réessayer', size: 'xl', onClick: () => refresh() }]"
    />

    <div v-else class="mt-2 flex max-w-xl flex-col gap-8">
      <header class="flex flex-col gap-2">
        <h1 class="m-0 text-(length:--fs-32) leading-tight font-semibold text-encre">
          Explorer
        </h1>
        <p class="m-0 text-base text-texte-secondaire">
          Explorer fait découvrir votre vitrine à ceux qui cherchent un professionnel.
        </p>
      </header>

      <StudioExplorerInterrupteur
        :actif="explorer.interrupteur"
        :desactive="interrupteurBloque"
        :en-cours="bascule"
        :erreur="erreurBascule"
        @change="basculer"
      />

      <StudioExplorerEtat :explorer="explorer" :etat="etat" :manques="manques" />

      <StudioExplorerChoixMetier
        :metier="explorer.metier"
        :requete="requete"
        :resultats="resultats"
        :en-recherche="rechercheEnCours"
        :recherche-active="rechercheActive"
        :aucun-resultat="aucunResultat"
        :erreur-recherche="erreurRecherche"
        :en-cours="metierEnCours"
        :erreur="erreurMetier"
        @saisir="saisir"
        @choisir="choisirMetier"
        @annuler="reinitialiserRecherche"
      />
    </div>
  </div>
</template>
