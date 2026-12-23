<script setup lang="ts">
import type { LieuExplorerDTO } from '#shared/dto/explorer'
import { cheminLieu } from '#shared/explorer'

// Villes (ou pays, tant qu'aucune ville n'a de vitrine) où l'on trouve des professionnels : les noms en grande typographie, le
// nombre de vitrines en exposant. Chaque nom est un lien natif vers la page du lieu.
const props = defineProps<{ lieux: readonly LieuExplorerDTO[] }>()

const TEXTES = {
  titre: 'Près de chez vous',
  aide: 'Choisissez une ville pour voir les vitrines de professionnels qui y travaillent.',
  vitrines: 'vitrines',
} as const

const entrees = computed(() => {
  const villes = props.lieux.filter((lieu) => lieu.ville !== null)
  return (villes.length > 0 ? villes : props.lieux).map((lieu) => ({
    cle: `${lieu.pays}-${lieu.slug}`,
    href: lieu.ville === null ? cheminLieu(lieu.pays) : cheminLieu(lieu.pays, lieu.slug),
    nom: lieu.libelle,
    nombre: lieu.nombre,
  }))
})
</script>

<template>
  <section id="villes" class="mx-auto w-full max-w-290 scroll-mt-20 px-4 py-14 md:px-6 md:py-20" aria-labelledby="titre-villes">
    <ExplorerTitreRubrique id="titre-villes" :titre="TEXTES.titre" :aide="TEXTES.aide" />
    <ul class="m-0 flex list-none flex-wrap items-baseline gap-x-6 gap-y-1 p-0 font-(family-name:--font-titre) text-[clamp(2.5rem,8vw,5rem)] leading-[1.1] font-normal tracking-[-0.03em] md:gap-x-10">
      <li v-for="entree in entrees" :key="entree.cle" class="m-0">
        <NuxtLink :to="entree.href" class="inline-flex min-h-(--cible-tactile) items-baseline text-encre no-underline transition-colors hover:text-accent-texte">
          {{ entree.nom }}<sup class="ml-1 font-(family-name:--font-texte) text-(length:--fs-14) font-bold tracking-normal text-accent-texte">{{ entree.nombre }}<span class="sr-only"> {{ TEXTES.vitrines }}</span></sup>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>
