<script setup lang="ts">
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { serviceDetailHref } from '#shared/services'
import { dureeLisible } from '~/utils/explorer-budget'

// Services gratuits : une bande teintée, sans photo, chaque titre en grande typographie. Un premier contact qui n'engage à rien.
defineProps<{ services: readonly CarteServiceExplorerDTO[] }>()

const TEXTES = { titre: 'Pour commencer, sans rien payer' } as const
</script>

<template>
  <section class="bg-accent-doux py-14 md:py-20" aria-labelledby="titre-gratuits">
    <div class="mx-auto grid w-full max-w-290 gap-8 px-4 md:px-6 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
      <h2 id="titre-gratuits" class="m-0 max-w-[12ch] text-[clamp(1.75rem,4vw,3rem)] leading-[1.08] font-medium tracking-[-0.025em] text-encre">
        {{ TEXTES.titre }}
      </h2>
      <ul class="m-0 grid list-none gap-x-10 gap-y-8 p-0 md:grid-cols-2">
        <li v-for="service in services" :key="`${service.vitrine.username}-${service.slug}`" class="group relative m-0 flex flex-col gap-3">
          <h3 class="m-0 text-(length:--fs-24) leading-tight font-medium text-balance text-encre">
            <NuxtLink :to="serviceDetailHref(service.vitrine.username, service.slug)" class="text-inherit no-underline decoration-1 underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
              {{ service.titre }}
            </NuxtLink>
            <span v-if="dureeLisible(service.dureeMin)" class="font-(family-name:--font-texte) text-(length:--fs-14) font-normal whitespace-nowrap text-encre">&nbsp; {{ dureeLisible(service.dureeMin) }}</span>
          </h3>
          <ExplorerSignature :vitrine="service.vitrine" class="[&_span]:text-encre!" />
        </li>
      </ul>
    </div>
  </section>
</template>
