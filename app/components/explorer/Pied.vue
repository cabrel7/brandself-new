<script setup lang="ts">
import { MARQUE } from '#shared/brand'
import { EXPLORER_CHEMIN } from '#shared/explorer'
import { ANCRE_DOMAINES, CHEMIN_CONNEXION, CHEMIN_CREER_VITRINE, CHEMIN_PROFESSIONNELS, CHEMIN_SERVICES } from '~/utils/explorer-nav'

// Pied de page d'Explorer : sombre, le logo et deux colonnes de liens. Aucun lien vers une page qui n'existe pas encore.
const TEXTES = {
  phrase: 'Les vitrines des professionnels : être trouvé, être compris, être contacté ou réservé.',
  explorer: 'Explorer',
  marque: MARQUE.nom,
} as const

const COLONNE_EXPLORER = [
  { libelle: 'Professionnels', to: CHEMIN_PROFESSIONNELS },
  { libelle: 'Services', to: CHEMIN_SERVICES },
  { libelle: 'Catégories', to: `${EXPLORER_CHEMIN}#${ANCRE_DOMAINES}` },
  { libelle: 'Villes', to: `${EXPLORER_CHEMIN}#villes` },
] as const

const COLONNE_MARQUE = [
  { libelle: 'Créer ma vitrine', to: CHEMIN_CREER_VITRINE },
  { libelle: 'Tarifs', to: '/tarifs' },
  { libelle: 'Se connecter', to: CHEMIN_CONNEXION },
] as const

// Année figée côté serveur : le client reprend la même valeur (pas de décalage d'hydratation).
const annee = useState<number>('annee-courante', () => new Date().getFullYear())
const classeLien = 'inline-flex min-h-(--cible-tactile) items-center text-(--sur-nuit-doux) no-underline hover:text-(--sur-nuit) hover:underline'
const classeTitreColonne = 'm-0 mb-2 text-(length:--fs-14) font-bold text-(--sur-nuit)'
</script>

<template>
  <footer class="bg-(--nuit) px-4 pt-14 pb-8 text-(--sur-nuit-doux) [--focus-couleur:var(--accent-doux)] md:px-6">
    <div class="mx-auto w-full max-w-290">
      <div class="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          <NuxtLink :to="EXPLORER_CHEMIN" :aria-label="`${MARQUE.nom}, Explorer`" class="inline-flex min-h-(--cible-tactile) items-center">
            <BsLogo variante="wordmark" fond="terracotta" class="h-8" />
          </NuxtLink>
          <p class="m-0 mt-3 max-w-xs">
            {{ TEXTES.phrase }}
          </p>
        </div>
        <nav :aria-label="TEXTES.explorer">
          <p :class="classeTitreColonne">
            {{ TEXTES.explorer }}
          </p>
          <ul class="m-0 list-none p-0">
            <li v-for="lien in COLONNE_EXPLORER" :key="lien.libelle">
              <NuxtLink :to="lien.to" :class="classeLien">
                {{ lien.libelle }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
        <nav :aria-label="TEXTES.marque">
          <p :class="classeTitreColonne">
            {{ TEXTES.marque }}
          </p>
          <ul class="m-0 list-none p-0">
            <li v-for="lien in COLONNE_MARQUE" :key="lien.libelle">
              <NuxtLink :to="lien.to" :class="classeLien">
                {{ lien.libelle }}
              </NuxtLink>
            </li>
          </ul>
        </nav>
      </div>
      <p class="m-0 mt-12 border-t border-(--nuit-bordure) pt-6 text-(length:--fs-14)">
        © {{ annee }} {{ MARQUE.nom }}
      </p>
    </div>
  </footer>
</template>
