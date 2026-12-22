<script setup lang="ts">
import type { LieuExplorerDTO } from '#shared/dto/explorer'
import { cheminLieu } from '#shared/explorer'
import { libellePaysVitrine } from '~/utils/seo-schema'
import { libelleNombreVitrines } from '~/utils/explorer-seo'

// Villes (ou pays, tant qu'aucune ville n'a de vitrine) où l'on trouve des professionnels : une rangée de grandes tuiles qui défile.
const props = defineProps<{ lieux: readonly LieuExplorerDTO[] }>()

const entrees = computed(() => {
  const villes = props.lieux.filter((lieu) => lieu.ville !== null)
  return (villes.length > 0 ? villes : props.lieux).map((lieu, index) => ({
    cle: `${lieu.pays}-${lieu.slug}`,
    href: lieu.ville === null ? cheminLieu(lieu.pays) : cheminLieu(lieu.pays, lieu.slug),
    nom: lieu.libelle,
    pays: libellePaysVitrine(lieu.pays) ?? '',
    nombre: lieu.nombre,
    rang: String(index + 1).padStart(2, '0'),
  }))
})
</script>

<template>
  <ul class="-mx-4 m-0 flex list-none snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:px-0">
    <li v-for="entree in entrees" :key="entree.cle" class="m-0 w-64 shrink-0 snap-start md:w-72">
      <NuxtLink
        :to="entree.href"
        class="flex h-56 flex-col justify-between rounded-(--rayon-carte) border border-(--nuit-bordure) bg-(--nuit-carte) p-5 text-(--sur-nuit) no-underline transition-colors hover:border-(--sur-nuit-doux)"
      >
        <span class="flex items-start justify-between text-(length:--fs-12) font-bold tracking-widest text-(--sur-nuit-doux) uppercase">
          {{ entree.pays }}
          <span>{{ entree.rang }}</span>
        </span>
        <span class="flex flex-col gap-1">
          <span class="font-(family-name:--font-titre) text-(length:--fs-32) leading-none font-medium">{{ entree.nom }}</span>
          <span class="text-(length:--fs-14) text-(--sur-nuit-doux)">{{ libelleNombreVitrines(entree.nombre) }}</span>
        </span>
      </NuxtLink>
    </li>
  </ul>
</template>
