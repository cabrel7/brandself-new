<script setup lang="ts">
import type { FicheProfessionnelExplorerDTO } from '#shared/dto/explorer'
import { MARQUE } from '#shared/brand'
import { CHEMIN_CREER_VITRINE } from '~/utils/explorer-nav'
import { CHEMIN_EXEMPLE_VITRINE } from '~/utils/explorer-accueil'

// Appel aux professionnels : plutôt que des promesses, une vraie vitrine en grand (son adresse, son portrait, ses prix, ses réalisations), cliquable.
// Sans vitrine à montrer (API en échec), une photo locale la remplace : dimensions déclarées et fond sombre de repli.
const props = defineProps<{ fiche?: FicheProfessionnelExplorerDTO | null }>()

const TEXTES = {
  question: 'Vous êtes professionnel ?',
  titre: 'Votre travail mérite d’être trouvé.',
  texte: 'Une adresse à votre nom, vos services avec leurs prix, vos réalisations, et un moyen simple de vous contacter ou de réserver.',
  creer: 'Créer ma vitrine',
  exemple: 'Voir cette vitrine',
} as const

const VISUEL = { url: '/explorer/besoins/dev-poste.webp', largeur: 900, hauteur: 599 } as const
const adresse = computed(() => `${MARQUE.domaine}/${props.fiche?.username ?? CHEMIN_EXEMPLE_VITRINE}`)
const situation = computed(() => [props.fiche?.metier, props.fiche?.ville].filter(Boolean).join(', '))
</script>

<template>
  <section class="overflow-hidden bg-accent-doux pt-14 md:pt-20" aria-labelledby="titre-appel">
    <div class="mx-auto grid w-full max-w-290 gap-10 px-4 md:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <div class="lg:pb-20">
        <p class="m-0 font-semibold text-encre">
          {{ TEXTES.question }}
        </p>
        <h2 id="titre-appel" class="m-0 mt-2 font-(family-name:--font-titre) text-[clamp(2rem,4.4vw,3.5rem)] leading-[1.06] font-medium tracking-[-0.025em] text-balance text-encre">
          {{ TEXTES.titre }}
        </h2>
        <p class="m-0 mt-5 max-w-[42ch] text-encre">
          {{ TEXTES.texte }}
        </p>
        <BsButton :to="CHEMIN_CREER_VITRINE" class="mt-8">
          {{ TEXTES.creer }}
        </BsButton>
      </div>

      <div class="group relative self-end rounded-t-(--rayon) bg-fond shadow-lg">
        <p class="m-0 truncate border-b border-bordure px-5 py-3 text-(length:--fs-14) font-semibold text-encre">
          {{ adresse }}
        </p>
        <div v-if="fiche" class="grid gap-x-6 gap-y-5 p-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:p-7">
          <div class="aspect-4/5 overflow-hidden rounded-t-full bg-surface max-sm:w-1/2">
            <ExplorerPortrait :vitrine="fiche" sizes="(min-width: 1024px) 240px, 40vw" />
          </div>
          <div class="min-w-0 self-center">
            <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-32) leading-tight font-medium text-encre">
              {{ fiche.nomAffiche }}
            </p>
            <p class="m-0 mt-1 text-texte-secondaire">
              {{ situation }}
            </p>
            <ul v-if="fiche.services.length > 0" class="m-0 mt-4 list-none p-0">
              <li v-for="service in fiche.services" :key="service.titre" class="m-0 flex flex-wrap items-baseline justify-between gap-x-4 border-t border-bordure py-3">
                <span class="text-encre">{{ service.titre }}</span>
                <ExplorerPrix :service="service" taille="petite" />
              </li>
            </ul>
            <NuxtLink :to="`/${fiche.username}`" class="inline-flex min-h-(--cible-tactile) items-center font-semibold text-accent-texte underline underline-offset-4 after:absolute after:inset-0 after:content-['']">
              {{ TEXTES.exemple }}<span class="sr-only"> : {{ fiche.nomAffiche }}</span>
            </NuxtLink>
          </div>
          <ul v-if="fiche.realisations.length > 0" class="m-0 -mb-5 grid h-28 list-none grid-cols-2 gap-3 overflow-hidden p-0 sm:col-span-2 md:-mb-7 md:h-40" aria-hidden="true">
            <li v-for="realisation in fiche.realisations" :key="realisation.slug" class="m-0 overflow-hidden rounded-t-sm bg-surface">
              <ExplorerImage :media="realisation.image" sizes="(min-width: 1024px) 300px, 45vw" class="size-full object-cover" />
            </li>
          </ul>
        </div>
        <div v-else class="relative aspect-3/2 overflow-hidden bg-(--nuit)">
          <img :src="VISUEL.url" :width="VISUEL.largeur" :height="VISUEL.hauteur" alt="" loading="lazy" decoding="async" class="absolute inset-0 size-full object-cover">
        </div>
      </div>
    </div>
  </section>
</template>
