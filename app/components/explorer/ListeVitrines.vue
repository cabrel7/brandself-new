<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import type { PaginationExplorer } from '~/utils/explorer-liste'

// Liste de vitrines d'Explorer : quatre états distincts (erreur, vide, 1, N) et une pagination par liens `?page=`
// (lisible sans JavaScript, explorable par les moteurs). Grille : 1 colonne à 390 px, 2 à 768, 3 à 1280.
withDefaults(defineProps<{
  vitrines: readonly CarteVitrineDTO[]
  pagination?: PaginationExplorer | null
  /** Le chargement a échoué : message + lien pour réessayer (`hrefReessayer`). */
  erreur?: boolean
  hrefReessayer?: string
  messageVide?: string
}>(), { pagination: null, erreur: false, hrefReessayer: undefined, messageVide: 'Aucune vitrine à découvrir pour le moment.' })

const TEXTES = {
  erreur: 'Les vitrines ne s’affichent pas. Réessayez dans un instant.',
  reessayer: 'Réessayer',
  precedent: 'Page précédente',
  suivant: 'Page suivante',
  navigation: 'Pagination',
} as const

const classeLienPage = 'inline-flex min-h-(--cible-tactile) min-w-(--cible-tactile) items-center justify-center rounded-(--rayon-interne) px-3 font-semibold text-encre no-underline hover:bg-surface'
</script>

<template>
  <div>
    <div v-if="erreur" role="alert" class="flex flex-col items-start gap-3 rounded-(--rayon-interne) border border-erreur p-4">
      <p class="m-0 font-semibold text-erreur">
        {{ TEXTES.erreur }}
      </p>
      <BsButton v-if="hrefReessayer" :to="hrefReessayer" variant="contour">
        {{ TEXTES.reessayer }}
      </BsButton>
    </div>

    <p v-else-if="vitrines.length === 0" class="m-0 text-texte-secondaire">
      {{ messageVide }}
    </p>

    <template v-else>
      <ul class="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 min-[1280px]:grid-cols-3">
        <ExplorerLigneVitrine v-for="vitrine in vitrines" :key="vitrine.username" :vitrine="vitrine" />
      </ul>

      <nav v-if="pagination" :aria-label="TEXTES.navigation" class="mt-8 flex flex-wrap items-center justify-center gap-1">
        <NuxtLink v-if="pagination.precedent" :to="pagination.precedent" rel="prev" :class="classeLienPage">
          <UIcon name="i-ph-caret-left" class="size-5" aria-hidden="true" />
          <span class="sr-only">{{ TEXTES.precedent }}</span>
        </NuxtLink>
        <NuxtLink
          v-for="lien in pagination.liens"
          :key="lien.numero"
          :to="lien.href"
          :aria-current="lien.courante ? 'page' : undefined"
          :class="[classeLienPage, lien.courante ? 'bg-accent-doux text-accent-texte' : '']"
        >
          {{ lien.numero }}
        </NuxtLink>
        <NuxtLink v-if="pagination.suivant" :to="pagination.suivant" rel="next" :class="classeLienPage">
          <UIcon name="i-ph-caret-right" class="size-5" aria-hidden="true" />
          <span class="sr-only">{{ TEXTES.suivant }}</span>
        </NuxtLink>
      </nav>
    </template>
  </div>
</template>
