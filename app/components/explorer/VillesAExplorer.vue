<script setup lang="ts">
import type { CarteRealisationExplorerDTO, LieuExplorerDTO } from '#shared/dto/explorer'
import { composerVilles, estLaVille } from '~/utils/explorer-accueil'
import { libelleNombreVitrines } from '~/utils/explorer-seo'

// « Près de chez vous » : à gauche, les villes les plus fournies en grande typographie, la première illustrée par un travail qui y a été fait ; à
// droite, tous les pays ouverts, chacun repliant la liste complète de ses villes (`details` natif : fonctionne sans JavaScript).
const props = defineProps<{ lieux: readonly LieuExplorerDTO[], realisations: readonly CarteRealisationExplorerDTO[] }>()

const TEXTES = { titre: 'Près de chez vous', pays: 'Tous les pays et leurs villes', tout: 'Tout le pays' } as const

const villes = computed(() => composerVilles(props.lieux))
/** Une réalisation d'une des villes montrées en grand, la plus fournie d'abord. */
const illustration = computed(() => {
  for (const ville of villes.value.grandes) {
    const realisation = props.realisations.find((r) => estLaVille(r.vitrine.ville, ville.nom))
    if (realisation) return { ville, realisation }
  }
  return null
})
</script>

<template>
  <section id="villes" class="scroll-mt-20 bg-surface py-14 md:py-20" aria-labelledby="titre-villes">
    <div class="mx-auto w-full max-w-290 px-4 md:px-6">
      <ExplorerTitreRubrique id="titre-villes" :titre="TEXTES.titre" />
      <div class="grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-16">
        <div v-if="villes.grandes.length > 0" class="grid content-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
          <figure v-if="illustration" class="group relative m-0 max-md:order-2">
            <div class="aspect-4/5 overflow-hidden rounded-sm bg-accent-doux max-md:aspect-4/3">
              <ExplorerImage :media="illustration.realisation.image" sizes="(min-width: 1024px) 28vw, (min-width: 768px) 45vw, 100vw" class="size-full object-cover" />
            </div>
            <figcaption class="mt-3 text-(length:--fs-14) text-texte-secondaire">
              <NuxtLink :to="illustration.ville.href" class="font-semibold text-encre no-underline underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">{{ illustration.ville.nom }}</NuxtLink> : {{ illustration.realisation.titre }}
            </figcaption>
          </figure>
          <ul class="m-0 list-none p-0">
            <li v-for="ville in villes.grandes" :key="ville.cle" class="m-0">
              <NuxtLink :to="ville.href" class="group flex min-h-(--cible-tactile) flex-wrap items-baseline gap-x-3 py-1 text-encre no-underline">
                <span class="font-(family-name:--font-titre) text-[clamp(2.25rem,3.6vw,2.75rem)] leading-[1.15] font-normal tracking-[-0.03em] decoration-2 underline-offset-8 group-hover:underline">{{ ville.nom }}</span>
                <span class="text-(length:--fs-14) text-texte-secondaire">{{ libelleNombreVitrines(ville.nombre) }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>

        <div>
          <h3 class="m-0 mb-2 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-encre">
            {{ TEXTES.pays }}
          </h3>
          <details v-for="pays in villes.pays" :key="pays.cle" name="pays-explorer" class="group border-b border-[color-mix(in_srgb,var(--encre)_22%,transparent)]">
            <summary class="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-(length:--fs-20) text-encre [&::-webkit-details-marker]:hidden">
              <span class="font-(family-name:--font-titre) font-medium">{{ pays.nom }}</span>
              <span class="flex items-center gap-3 text-(length:--fs-14) text-texte-secondaire">
                <template v-if="pays.nombre > 0">{{ libelleNombreVitrines(pays.nombre) }}</template>
                <UIcon name="i-ph-caret-down" class="size-5 text-encre transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </span>
            </summary>
            <ul class="m-0 flex list-none flex-wrap gap-x-5 p-0 pb-4">
              <li class="m-0">
                <NuxtLink :to="pays.href" class="inline-flex min-h-(--cible-tactile) items-center font-semibold text-accent-texte underline underline-offset-4">
                  {{ TEXTES.tout }}<span class="sr-only"> : {{ pays.nom }}</span>
                </NuxtLink>
              </li>
              <li v-for="ville in pays.villes" :key="ville.cle" class="m-0">
                <NuxtLink :to="ville.href" class="inline-flex min-h-(--cible-tactile) min-w-(--cible-tactile) items-center text-encre no-underline underline-offset-4 hover:underline">
                  {{ ville.nom }}
                </NuxtLink>
              </li>
            </ul>
          </details>
        </div>
      </div>
    </div>
  </section>
</template>
