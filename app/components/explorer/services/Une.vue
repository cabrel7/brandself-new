<script setup lang="ts">
import type { CarteServiceExplorerDTO } from '#shared/dto/explorer'
import { serviceDetailHref } from '#shared/services'

// Le service du jour, en ouverture : sa photo en très grand, bord à bord sur mobile, et le texte qui la chevauche sur grand écran.
const props = defineProps<{ service: CarteServiceExplorerDTO }>()

const TEXTES = { surtitre: 'Aujourd’hui', compris: 'Compris :', voir: 'Voir ce service' } as const
const href = computed(() => serviceDetailHref(props.service.vitrine.username, props.service.slug))
</script>

<template>
  <article class="group relative mx-auto grid w-full max-w-290 md:px-6 lg:grid-cols-12 lg:items-end">
    <div v-if="service.image" class="aspect-4/3 overflow-hidden bg-surface md:rounded-sm lg:col-span-9 lg:col-start-1 lg:row-start-1 lg:aspect-16/9">
      <ExplorerImage :media="service.image" sizes="(min-width: 1280px) 870px, 100vw" prioritaire class="size-full object-cover" />
    </div>
    <div class="relative flex flex-col gap-4 bg-fond px-4 pt-6 md:px-0 lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:mb-[-1px] lg:px-10 lg:pt-10">
      <p class="m-0 font-semibold text-texte-secondaire">
        {{ TEXTES.surtitre }}
      </p>
      <h2 class="m-0 text-[clamp(2rem,4vw,3.25rem)] leading-[1.06] font-medium tracking-[-0.025em] text-balance text-encre">
        {{ service.titre }}
      </h2>
      <p v-if="service.inclus.length > 0" class="m-0 max-w-[46ch] text-texte-secondaire">
        {{ TEXTES.compris }} {{ service.inclus.join(', ') }}.
      </p>
      <ExplorerPrix :service="service" taille="grande" />
      <ExplorerSignature :vitrine="service.vitrine" avatar />
      <NuxtLink :to="href" class="inline-flex min-h-(--cible-tactile) w-fit items-center gap-2 font-semibold text-accent-texte underline underline-offset-4 after:absolute after:inset-0 after:content-['']">
        {{ TEXTES.voir }}<span class="sr-only"> : {{ service.titre }}</span>
      </NuxtLink>
    </div>
  </article>
</template>
