<script setup lang="ts">
import { cheminCategorie } from '#shared/explorer'
import { CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'
import { paysPourRecherche } from '~/utils/explorer-liste'

// Page d'Explorer inconnue (404) ou en incident : on garde le cadre d'Explorer (barre du haut, recherche, pied de page), avec de quoi repartir.
withDefaults(defineProps<{ titre: string, message: string, introuvable?: boolean }>(), { introuvable: true })

const TEXTES = { professionnels: 'Voir les professionnels', domaines: 'Ou parcourez un domaine' } as const
const { data: reperes } = useExplorerReperes()
const domaines = computed(() => reperes.value.domaines.filter((domaine) => domaine.nombre > 0).map(({ slug, libelle }) => ({ libelle, href: cheminCategorie(slug) })))
</script>

<template>
  <ExplorerCadre libre>
    <div class="mx-auto w-full max-w-290 px-4 pt-10 pb-16 md:px-6 md:pt-16 md:pb-24">
      <ExplorerTetePage :titre="titre" :chapo="message">
        <ExplorerChampRecherche :lieux="paysPourRecherche(reperes.lieux)" class="max-w-176" />
        <BsButton :to="CHEMIN_PROFESSIONNELS" variant="contour" class="w-fit">
          {{ TEXTES.professionnels }}
        </BsButton>
      </ExplorerTetePage>
      <section v-if="introuvable && domaines.length > 0" class="border-t border-encre pt-6" aria-labelledby="titre-domaines-404">
        <h2 id="titre-domaines-404" class="m-0 mb-2 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-texte-secondaire">
          {{ TEXTES.domaines }}
        </h2>
        <ExplorerListeCategories :entrees="domaines" />
      </section>
    </div>
  </ExplorerCadre>
</template>
