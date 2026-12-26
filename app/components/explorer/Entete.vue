<script setup lang="ts">
import { MARQUE } from '#shared/brand'
import { EXPLORER_CHEMIN } from '#shared/explorer'
import { CHEMIN_CONNEXION, CHEMIN_CREER_VITRINE, CHEMIN_STUDIO, NAV_EXPLORER, entreeActive } from '~/utils/explorer-nav'

// Barre du haut d'Explorer : logo, quatre entrées, recherche, puis « Connexion » + « Créer ma vitrine » pour un visiteur,
// « Studio » + pastille d'identité pour un utilisateur connecté (lu côté navigateur seulement). Sous 1024 px (`lg`), la navigation passe
// dans la barre d'onglets du bas (ExplorerBarreBasse). Logo, libellés et forme des boutons : ceux de l'accueil du site (MarketingEntete).
const TEXTES = {
  evitement: 'Aller au contenu',
  navigation: 'Navigation d’Explorer',
  recherche: 'Rechercher un professionnel',
  connexion: 'Connexion',
  creer: 'Créer ma vitrine',
  studio: 'Studio',
  compte: 'Votre compte',
} as const

const CHEMIN_RECHERCHE = `${EXPLORER_CHEMIN}/recherche`
const route = useRoute()
const { connecte, initiale } = useExplorerConnecte()
</script>

<template>
  <header class="sticky top-0 z-40 border-b border-bordure bg-fond/95 backdrop-blur-sm">
    <a
      href="#haut"
      class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-(--rayon-interne) focus:bg-encre focus:px-4 focus:py-3 focus:text-fond"
    >{{ TEXTES.evitement }}</a>

    <div class="mx-auto flex min-h-16 w-full max-w-290 items-center justify-between gap-3 px-4 md:px-6">
      <div class="flex shrink-0 items-center gap-8">
        <NuxtLink :to="EXPLORER_CHEMIN" :aria-label="`${MARQUE.nom}, Explorer`" class="inline-flex min-h-(--cible-tactile) shrink-0 items-center">
          <BsLogo variante="wordmark" class="h-8 md:hidden" />
          <BsLogo variante="horizontal" class="hidden h-10 md:block" />
        </NuxtLink>
        <nav :aria-label="TEXTES.navigation" class="hidden items-center gap-1 lg:flex">
          <NuxtLink
            v-for="entree in NAV_EXPLORER"
            :key="entree.to"
            :to="entree.to"
            :aria-current="entreeActive(entree, route.path) ? 'page' : undefined"
            class="inline-flex min-h-(--cible-tactile) items-center border-b-2 px-3 font-medium no-underline transition-colors hover:text-encre"
            :class="entreeActive(entree, route.path) ? 'border-accent text-encre' : 'border-transparent text-texte-secondaire'"
          >
            {{ entree.libelle }}
          </NuxtLink>
        </nav>
      </div>

      <div class="flex shrink-0 items-center gap-1 md:gap-2">
        <NuxtLink :to="CHEMIN_RECHERCHE" class="inline-grid size-11 place-items-center rounded-(--rayon-interne) text-encre transition-colors hover:bg-surface">
          <UIcon name="i-ph-magnifying-glass" class="size-6" aria-hidden="true" />
          <span class="sr-only">{{ TEXTES.recherche }}</span>
        </NuxtLink>
        <template v-if="connecte">
          <NuxtLink
            :to="CHEMIN_STUDIO"
            class="inline-flex min-h-(--cible-tactile) items-center gap-2 rounded-(--rayon) bg-encre px-4 font-semibold whitespace-nowrap text-fond no-underline transition-opacity hover:opacity-90"
          >
            {{ TEXTES.studio }}
          </NuxtLink>
          <span class="inline-grid size-10 place-items-center rounded-full bg-accent-doux font-(family-name:--font-titre) font-semibold text-accent-texte" role="img" :aria-label="TEXTES.compte">
            <template v-if="initiale">{{ initiale }}</template>
            <UIcon v-else name="i-ph-user" class="size-5" aria-hidden="true" />
          </span>
        </template>
        <template v-else>
          <NuxtLink
            :to="CHEMIN_CONNEXION"
            class="inline-flex min-h-(--cible-tactile) items-center rounded-(--rayon-interne) px-3 font-semibold whitespace-nowrap text-encre no-underline transition-colors hover:bg-surface"
          >
            {{ TEXTES.connexion }}
          </NuxtLink>
          <BsButton :to="CHEMIN_CREER_VITRINE" class="hidden! min-h-(--cible-tactile)! px-4! whitespace-nowrap md:inline-flex!">
            {{ TEXTES.creer }}
          </BsButton>
        </template>
      </div>
    </div>
  </header>
</template>
