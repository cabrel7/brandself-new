<script setup lang="ts">
import type { DomaineIllustre } from '~/utils/explorer-accueil'
import { libelleNombreVitrines } from '~/utils/explorer-seo'
import type { ElementFilExplorer } from '~/utils/explorer-seo'

// Page « Domaines » : un sommaire illustré. Une ligne par domaine, avec son nom en grand, quelques métiers réellement présents et la photo d'un service
// de ce domaine. Un domaine sans vitrine y figure aussi, sans nombre.
defineProps<{
  titre: string
  chapo: string
  fil: readonly ElementFilExplorer[]
  domaines: readonly DomaineIllustre[]
  erreur: boolean
}>()
const emit = defineEmits<{ reessayer: [] }>()

const TEXTES = { erreur: 'Les domaines ne s’affichent pas. Réessayez dans un instant.', reessayer: 'Réessayer' } as const
/** Photos chargées tout de suite : celles du premier écran. */
const PRIORITAIRES = 2
</script>

<template>
  <div class="mx-auto w-full max-w-290 px-4 pt-6 pb-16 md:px-6 md:pt-10 md:pb-24">
    <ExplorerTetePage :titre="titre" :chapo="chapo" :fil="fil" />

    <div v-if="erreur || domaines.length === 0" role="alert" class="flex flex-col items-start gap-3 rounded-(--rayon-interne) border border-erreur p-4">
      <p class="m-0 font-semibold text-erreur">
        {{ TEXTES.erreur }}
      </p>
      <BsButton variant="contour" @click="emit('reessayer')">
        {{ TEXTES.reessayer }}
      </BsButton>
    </div>

    <ul v-else class="m-0 list-none border-b border-encre p-0">
      <li
        v-for="(domaine, index) in domaines"
        :key="domaine.slug"
        class="group relative m-0 grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-4 border-t border-encre py-4 md:grid-cols-[minmax(0,1fr)_16rem] md:gap-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,3fr)_minmax(0,4fr)] lg:gap-10"
      >
        <h2 class="m-0 self-end text-[clamp(1.5rem,4vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em] text-balance wrap-break-word md:max-lg:self-end lg:self-center">
          <NuxtLink :to="domaine.href" class="text-encre no-underline decoration-2 underline-offset-8 group-hover:underline after:absolute after:inset-0 after:content-['']">
            {{ domaine.libelle }}
          </NuxtLink>
        </h2>
        <div class="col-start-1 self-start text-(length:--fs-14) lg:col-start-2 lg:self-center lg:text-(length:--fs-16)">
          <p v-if="domaine.nombre > 0" class="m-0 font-semibold text-encre">
            {{ libelleNombreVitrines(domaine.nombre) }}
          </p>
          <p v-if="domaine.metiers.length > 0" class="m-0 mt-1 text-texte-secondaire">
            {{ domaine.metiers.join(', ') }}
          </p>
        </div>
        <div v-if="domaine.photo" class="col-start-2 row-span-2 row-start-1 aspect-square overflow-hidden rounded-sm bg-surface md:aspect-2/1 lg:col-start-3 lg:row-span-1">
          <ExplorerImage
            :media="domaine.photo"
            :prioritaire="index < PRIORITAIRES"
            sizes="(min-width: 1024px) 330px, (min-width: 768px) 256px, 112px"
            class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        </div>
      </li>
    </ul>
  </div>
</template>
