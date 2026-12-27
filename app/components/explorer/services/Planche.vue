<script setup lang="ts">
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'

// Résultats d'un filtre : une planche de sept places aux proportions différentes (deux grandes photos en vis-à-vis, un portrait haut, des formats
// moyens), qui se répète tant que la liste continue. En dessous de 1024 px, la planche se resserre : une grande entrée, puis six lignes à petite photo, sur
// deux colonnes à partir de 768 px. Une liste de 150 services reste ainsi parcourable au doigt.
defineProps<{ services: readonly CarteServiceExplorerDTO[] }>()

interface Place { largeur: string, cadre: string, grande: boolean, sizes: string }

const PLACES: readonly Place[] = [
  { largeur: 'md:col-span-2 lg:col-span-7', cadre: 'aspect-3/2', grande: true, sizes: '(min-width: 1024px) 58vw, 100vw' },
  { largeur: 'lg:col-span-5', cadre: 'aspect-square', grande: false, sizes: '40vw' },
  { largeur: 'lg:col-span-4', cadre: 'aspect-4/3', grande: false, sizes: '33vw' },
  { largeur: 'lg:col-span-3', cadre: 'aspect-3/4', grande: false, sizes: '25vw' },
  { largeur: 'lg:col-span-5', cadre: 'aspect-3/2', grande: false, sizes: '40vw' },
  { largeur: 'lg:col-span-5', cadre: 'aspect-square', grande: false, sizes: '40vw' },
  { largeur: 'lg:col-span-7', cadre: 'aspect-3/2', grande: false, sizes: '58vw' },
]
const place = (index: number): Place => PLACES[index % PLACES.length] ?? PLACES[0]!
</script>

<template>
  <ul class="m-0 grid list-none gap-x-6 gap-y-7 p-0 md:grid-cols-2 md:gap-y-8 lg:grid-cols-12 lg:gap-y-16">
    <li v-for="(service, index) in services" :key="`${service.vitrine.username}-${service.slug}`" class="m-0" :class="place(index).largeur">
      <ExplorerServicesCarte
        niveau="h2"
        :service="service"
        :cadre="place(index).cadre"
        :grande="place(index).grande"
        :ligne-sous="place(index).grande ? undefined : 'lg'"
        :cote-a-cote-tablette="place(index).grande"
        :sizes="place(index).sizes"
      />
    </li>
  </ul>
</template>
