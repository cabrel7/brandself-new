<script setup lang="ts">
import { composerDomaines } from '~/utils/explorer-accueil'
import type { DomaineIllustre } from '~/utils/explorer-accueil'
import { libelleNombreVitrines } from '~/utils/explorer-seo'
import type { ElementFilExplorer } from '~/utils/explorer-seo'

// Page « Domaines » : quatre domaines en grand, renouvelés chaque jour, chacun avec un travail réel et quelques métiers ; puis tous les autres par leur
// nom, en deux colonnes. Un domaine sans vitrine y figure aussi, sans nombre.
const props = defineProps<{
  titre: string
  chapo: string
  fil: readonly ElementFilExplorer[]
  domaines: readonly DomaineIllustre[]
  erreur: boolean
}>()
const emit = defineEmits<{ reessayer: [] }>()

const TEXTES = { erreur: 'Les domaines ne s’affichent pas. Réessayez dans un instant.', reessayer: 'Réessayer' } as const

// Le serveur et le navigateur composent la page du même jour.
const jour = useState('explorer-domaines-jour', () => new Date().toISOString())
const composes = computed(() => composerDomaines(props.domaines, new Date(jour.value)))

/** Quatre places inégales : large et haute, puis l'inverse. Sur téléphone : une pleine largeur, deux côte à côte, une pleine largeur. */
const PLACES = [
  { largeur: 'col-span-2 lg:col-span-7', cadre: 'aspect-4/3 md:aspect-2/1 lg:aspect-auto lg:h-104', titre: 'text-[clamp(1.75rem,3.6vw,2.75rem)]', sizes: '(min-width: 1024px) 640px, 100vw' },
  { largeur: 'lg:col-span-5', cadre: 'aspect-4/5 md:aspect-4/3 lg:aspect-auto lg:h-104', titre: 'text-[clamp(1.25rem,3.6vw,2.25rem)]', sizes: '(min-width: 1024px) 460px, 50vw' },
  { largeur: 'lg:col-span-5', cadre: 'aspect-4/5 md:aspect-4/3 lg:aspect-auto lg:h-80', titre: 'text-[clamp(1.25rem,3.6vw,2.25rem)]', sizes: '(min-width: 1024px) 460px, 50vw' },
  { largeur: 'col-span-2 lg:col-span-7', cadre: 'aspect-4/3 md:aspect-2/1 lg:aspect-auto lg:h-80', titre: 'text-[clamp(1.75rem,3.6vw,2.75rem)]', sizes: '(min-width: 1024px) 640px, 100vw' },
] as const
/** Un domaine qui resterait seul sur sa rangée la prend entière. */
const seul = (index: number): boolean => index === composes.value.duJour.length - 1 && index % 2 === 0
const place = (index: number) => PLACES[index % PLACES.length] ?? PLACES[0]
</script>

<template>
  <div class="mx-auto w-full max-w-290 px-4 pt-4 pb-16 md:px-6 md:pt-10 md:pb-24">
    <ExplorerTetePage :titre="titre" :chapo="chapo" :fil="fil" compacte />

    <div v-if="erreur || domaines.length === 0" role="alert" class="flex flex-col items-start gap-3 rounded-(--rayon-interne) border border-erreur p-4">
      <p class="m-0 font-semibold text-erreur">
        {{ TEXTES.erreur }}
      </p>
      <BsButton variant="contour" @click="emit('reessayer')">
        {{ TEXTES.reessayer }}
      </BsButton>
    </div>

    <template v-else>
      <ul v-if="composes.duJour.length > 0" class="mt-3 mb-12 grid list-none grid-cols-2 gap-x-4 gap-y-8 p-0 md:mb-20 md:gap-x-6 md:gap-y-10 lg:grid-cols-12 lg:gap-y-14">
        <li v-for="(domaine, index) in composes.duJour" :key="domaine.slug" class="group relative m-0" :class="seul(index) ? 'col-span-2 lg:col-span-12' : place(index).largeur">
          <div class="overflow-hidden rounded-sm bg-surface" :class="seul(index) ? 'aspect-4/3 md:aspect-5/2' : place(index).cadre">
            <ExplorerImage
              v-if="domaine.photo"
              :media="domaine.photo"
              :prioritaire="index === 0"
              :sizes="place(index).sizes"
              class="size-full object-cover object-[50%_30%] transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          </div>
          <h2 class="mt-3 mb-0 leading-[1.08] font-medium tracking-[-0.02em] text-balance wrap-break-word md:mt-4" :class="place(index).titre">
            <NuxtLink :to="domaine.href" class="text-encre no-underline decoration-2 underline-offset-8 group-hover:underline after:absolute after:inset-0 after:content-['']">
              {{ domaine.libelle }}
            </NuxtLink>
          </h2>
          <p class="m-0 mt-2 font-semibold text-encre max-md:text-(length:--fs-14)">
            {{ libelleNombreVitrines(domaine.nombre) }}
          </p>
          <p v-if="domaine.metiers.length > 0" class="m-0 mt-0.5 text-texte-secondaire max-md:text-(length:--fs-14)">
            {{ domaine.metiers.join(', ') }}
          </p>
        </li>
      </ul>

      <ul v-if="composes.autres.length > 0" class="m-0 list-none gap-x-12 border-t border-encre p-0 md:columns-2">
        <li v-for="domaine in composes.autres" :key="domaine.slug" class="group relative m-0 break-inside-avoid border-b border-bordure py-4">
          <div class="flex items-baseline justify-between gap-4">
            <h2 class="m-0 text-[clamp(1.375rem,2.4vw,1.75rem)] leading-tight font-medium tracking-[-0.015em] text-balance">
              <NuxtLink :to="domaine.href" class="text-encre no-underline decoration-1 underline-offset-4 group-hover:underline after:absolute after:inset-0 after:content-['']">
                {{ domaine.libelle }}
              </NuxtLink>
            </h2>
            <p v-if="domaine.nombre > 0" class="m-0 shrink-0 text-(length:--fs-14) font-semibold text-encre">
              {{ libelleNombreVitrines(domaine.nombre) }}
            </p>
          </div>
          <p v-if="domaine.metiers.length > 0" class="m-0 mt-1 text-(length:--fs-14) text-texte-secondaire">
            {{ domaine.metiers.join(', ') }}
          </p>
        </li>
      </ul>
    </template>
  </div>
</template>
