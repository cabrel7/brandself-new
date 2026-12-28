<script setup lang="ts">
import { MARQUE } from '#shared/brand'
import { EXPLORER_CHEMIN } from '#shared/explorer'
import { composerVilles } from '~/utils/explorer-accueil'
import { CHEMIN_CONNEXION, CHEMIN_CREER_VITRINE, CHEMIN_DOMAINES, CHEMIN_PROFESSIONNELS, CHEMIN_REALISATIONS, CHEMIN_SERVICES } from '~/utils/explorer-nav'

// Pied de page d'Explorer : sombre, le logo, les pages, puis les lieux RÉELS (pays ouverts et villes les plus fournies, donnés par l'API). Aucun lien
// vers une page ou une ancre qui n'existe pas : si l'API ne répond pas, la colonne des lieux est absente.
const TEXTES = {
  phrase: 'Les vitrines des professionnels : être trouvé, être compris, être contacté ou réservé.',
  explorer: 'Explorer',
  pays: 'Pays',
  villes: 'Villes',
  marque: MARQUE.nom,
} as const

const COLONNE_EXPLORER = [
  { libelle: 'Professionnels', to: CHEMIN_PROFESSIONNELS },
  { libelle: 'Services', to: CHEMIN_SERVICES },
  { libelle: 'Réalisations', to: CHEMIN_REALISATIONS },
  { libelle: 'Domaines', to: CHEMIN_DOMAINES },
] as const

const COLONNE_MARQUE = [
  { libelle: 'Créer ma vitrine', to: CHEMIN_CREER_VITRINE },
  { libelle: 'Tarifs', to: '/tarifs' },
  { libelle: 'Connexion', to: CHEMIN_CONNEXION },
] as const

const { data: reperes } = useExplorerReperes()
const colonnes = computed(() => {
  const { grandes, pays } = composerVilles(reperes.value.lieux)
  return [
    { titre: TEXTES.explorer, liens: COLONNE_EXPLORER },
    { titre: TEXTES.pays, liens: pays.map(({ nom, href }) => ({ libelle: nom, to: href })) },
    { titre: TEXTES.villes, liens: grandes.map(({ nom, href }) => ({ libelle: nom, to: href })) },
    { titre: TEXTES.marque, liens: COLONNE_MARQUE },
  ].filter((colonne) => colonne.liens.length > 0)
})

// Année figée côté serveur : le client reprend la même valeur (pas de décalage d'hydratation).
const annee = useState<number>('annee-courante', () => new Date().getFullYear())
</script>

<template>
  <footer class="bg-(--nuit) pt-14 pb-8 text-(--sur-nuit-doux) [--focus-couleur:var(--accent-doux)]">
    <div class="mx-auto w-full max-w-290 px-4 md:px-6">
      <div class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div>
          <NuxtLink :to="EXPLORER_CHEMIN" :aria-label="`${MARQUE.nom}, Explorer`" class="inline-flex min-h-(--cible-tactile) items-center">
            <BsLogo variante="horizontal" fond="terracotta" class="h-10" />
          </NuxtLink>
          <p class="m-0 mt-3 max-w-xs">
            {{ TEXTES.phrase }}
          </p>
        </div>
        <div class="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
          <nav v-for="colonne in colonnes" :key="colonne.titre" :aria-label="colonne.titre">
            <p class="m-0 mb-2 text-(length:--fs-14) font-bold text-(--sur-nuit)">
              {{ colonne.titre }}
            </p>
            <ul class="m-0 list-none p-0">
              <li v-for="lien in colonne.liens" :key="lien.to + lien.libelle" class="m-0">
                <NuxtLink :to="lien.to" class="inline-flex min-h-(--cible-tactile) min-w-(--cible-tactile) items-center text-(--sur-nuit-doux) no-underline underline-offset-4 hover:text-(--sur-nuit) hover:underline">
                  {{ lien.libelle }}
                </NuxtLink>
              </li>
            </ul>
          </nav>
        </div>
      </div>
      <p class="m-0 mt-12 border-t border-(--nuit-bordure) pt-6 text-(length:--fs-14)">
        © {{ annee }} {{ MARQUE.nom }}
      </p>
    </div>
  </footer>
</template>
