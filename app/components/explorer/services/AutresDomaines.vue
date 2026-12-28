<script setup lang="ts">
import type { EnfantExplorerDTO } from '#shared/dto/explorer'
import { libelleNombreServices } from '~/utils/explorer-seo'
import { hrefPlancheServices, hrefServicesFiltres } from '~/utils/explorer-services'

// Fin de la vue d'ensemble : les domaines qui n'ont pas de rayon aujourd'hui, à la suite, en grande typographie, chacun avec son nombre de services et
// un lien vers sa planche ; puis la porte vers tous les services. Un domaine encore sans service se lit, sans lien ni « 0 ».
defineProps<{ domaines: readonly EnfantExplorerDTO[], total: number }>()

const TEXTES = { titre: 'Les autres domaines' } as const
const classeNom = 'font-(family-name:--font-titre) text-[clamp(1.5rem,3.6vw,2.5rem)] leading-tight font-medium tracking-[-0.02em]'
</script>

<template>
  <section class="mx-auto w-full max-w-290 px-4 py-14 md:px-6 md:py-20" aria-labelledby="titre-autres-domaines">
    <template v-if="domaines.length > 0">
      <h2 id="titre-autres-domaines" class="m-0 mb-3 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-texte-secondaire">
        {{ TEXTES.titre }}
      </h2>
      <ul class="m-0 mb-10 flex list-none flex-wrap gap-x-8 gap-y-1 p-0 md:gap-x-12">
        <li v-for="domaine in domaines" :key="domaine.slug" class="m-0">
          <NuxtLink v-if="domaine.nombre > 0" :to="hrefServicesFiltres({ domaine: domaine.slug })" aria-current-value="false" class="group inline-flex min-h-(--cible-tactile) items-start gap-1.5 py-1.5 text-encre no-underline">
            <span class="decoration-2 underline-offset-8 group-hover:underline" :class="classeNom">{{ domaine.libelle }}</span>
            <span class="pt-1 text-(length:--fs-16) font-semibold text-accent-texte">{{ domaine.nombre }}<span class="sr-only"> {{ domaine.nombre > 1 ? 'services' : 'service' }}</span></span>
          </NuxtLink>
          <span v-else class="inline-flex min-h-(--cible-tactile) items-start py-1.5 text-texte-secondaire" :class="classeNom">{{ domaine.libelle }}</span>
        </li>
      </ul>
    </template>
    <h2 v-else id="titre-autres-domaines" class="sr-only">
      {{ libelleNombreServices(total) }}
    </h2>
    <BsButton :to="hrefPlancheServices({})">
      {{ total > 1 ? `Voir les ${libelleNombreServices(total)}` : 'Voir le service' }}
    </BsButton>
  </section>
</template>
