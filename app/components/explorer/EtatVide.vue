<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'
import { CHEMIN_CREER_VITRINE } from '~/utils/explorer-nav'

// Rien à montrer ici : une phrase honnête, une sortie utile pour quelqu'un qui CHERCHE (l'action principale), et de vraies vitrines à découvrir.
// « Créer ma vitrine » n'est qu'un lien discret, pour les professionnels de passage. Le slot `titre` remplace le titre par une phrase qui contient un lien.
withDefaults(defineProps<{
  titre: string
  message: string
  href: string
  libelle: string
  /** Vitrines existantes à montrer sous le message. */
  vitrines?: readonly CarteVitrineDTO[]
  titreVitrines?: string
  appel?: boolean
}>(), { vitrines: () => [], titreVitrines: 'En attendant, découvrez', appel: false })

const TEXTES = { pro: 'Vous êtes professionnel ?', creer: 'Créer ma vitrine' } as const
</script>

<template>
  <div>
    <div class="flex flex-col items-start gap-4 border-l-4 border-accent py-2 pl-6 md:pl-10">
      <p class="m-0 max-w-2xl text-balance font-(family-name:--font-titre) text-[clamp(1.75rem,4vw,2.75rem)] leading-[1.1] font-medium tracking-[-0.02em]">
        <slot name="titre">
          {{ titre }}
        </slot>
      </p>
      <p class="m-0 max-w-xl text-texte-secondaire">
        {{ message }}
      </p>
      <BsButton :to="href" class="mt-2">
        {{ libelle }}
      </BsButton>
      <p v-if="appel" class="m-0 text-(length:--fs-14) text-texte-secondaire">
        {{ TEXTES.pro }}
        <NuxtLink :to="CHEMIN_CREER_VITRINE" class="inline-flex min-h-(--cible-tactile) items-center font-semibold text-accent-texte underline underline-offset-4">
          {{ TEXTES.creer }}
        </NuxtLink>
      </p>
    </div>
    <section v-if="vitrines.length > 0" class="mt-14" aria-labelledby="titre-vitrines-existantes">
      <h2 id="titre-vitrines-existantes" class="m-0 mb-6 text-(length:--fs-24) leading-tight font-medium text-encre">
        {{ titreVitrines }}
      </h2>
      <ul class="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-8 p-0 lg:grid-cols-4">
        <ExplorerCarteVitrine v-for="vitrine in vitrines" :key="vitrine.username" :vitrine="vitrine" />
      </ul>
    </section>
  </div>
</template>
