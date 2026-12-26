<script setup lang="ts">
import type { CarteRealisationExplorerDTO, CarteVitrineDTO, PageListeDTO } from '#shared/dto/explorer'
import { cheminLieu } from '#shared/explorer'
import type { EtatDefilement } from '~/composables/useDefilementInfini'
import { estLaVille, villesDuPays } from '~/utils/explorer-accueil'
import { entreesLieux, entreesVilles } from '~/utils/explorer-liste'
import type { ElementFilExplorer } from '~/utils/explorer-seo'
import { libelleNombreProfessionnels, libelleNombreVitrines, localisationPays } from '~/utils/explorer-seo'

// Page d'un pays : ses villes d'abord, en grand et illustrées par un travail qui en vient (jamais un portrait, pour ne pas montrer deux fois les mêmes
// personnes), les villes encore sans vitrine en liens compacts, puis les professionnels.
const props = defineProps<{
  pays: string
  donnees: PageListeDTO
  fil: readonly ElementFilExplorer[]
  vitrines: readonly CarteVitrineDTO[]
  realisations: readonly CarteRealisationExplorerDTO[]
  defilement: EtatDefilement
  hrefSuivant: string | null
}>()

const VILLES_ILLUSTREES_MAX = 5
const PAYS_VOISINS_MAX = 8
const SECOURS_MAX = 4
const { data: reperes } = useExplorerReperes()

const ouSe = computed(() => localisationPays(props.pays) ?? props.donnees.titre)
const garnies = computed(() => props.donnees.enfants.filter((ville) => ville.nombre > 0))
const sousTitre = computed(() => [libelleNombreProfessionnels(props.donnees.total), villesDuPays(props.donnees.total, garnies.value)].filter(Boolean).join(', '))
const enGrand = computed(() => garnies.value.slice(0, VILLES_ILLUSTREES_MAX).map((ville) => ({
  ...ville,
  href: cheminLieu(props.pays, ville.slug),
  realisation: props.realisations.find((r) => estLaVille(r.vitrine.ville, ville.libelle)) ?? null,
})))
/** Places sur 6 colonnes, sans trou : une seule ville sur toute la largeur, trois en 1 + 2, cinq en 2 + 3. */
function place(index: number): 'pleine' | 'moitie' | 'tiers' {
  if (index === 0 && enGrand.value.length % 2 === 1 && enGrand.value.length < VILLES_ILLUSTREES_MAX) return 'pleine'
  return enGrand.value.length === VILLES_ILLUSTREES_MAX && index >= 2 ? 'tiers' : 'moitie'
}
const COLONNES = { pleine: 'md:col-span-6', moitie: 'md:col-span-3', tiers: 'md:col-span-2' } as const
const CADRES = { pleine: 'aspect-3/2 md:aspect-21/9', moitie: 'aspect-3/2', tiers: 'aspect-4/3' } as const
const autres = computed(() => entreesVilles(props.pays, [...garnies.value.slice(VILLES_ILLUSTREES_MAX), ...props.donnees.enfants.filter((ville) => ville.nombre === 0)]))
const voisins = computed(() => entreesLieux(reperes.value.lieux.filter((lieu) => lieu.ville === null && lieu.nombre > 0 && lieu.pays.toLowerCase() !== props.pays).slice(0, PAYS_VOISINS_MAX)))
</script>

<template>
  <div class="mx-auto w-full max-w-290 px-4 pt-6 pb-16 md:px-6 md:pt-10 md:pb-24">
    <ExplorerTetePage :titre="donnees.titre" :fil="fil" geant serree>
      <p v-if="donnees.total > 0" class="m-0 text-(length:--fs-20) text-texte-secondaire">
        {{ sousTitre }}
      </p>
    </ExplorerTetePage>

    <ExplorerBientot
      v-if="donnees.total === 0"
      :titre="`Aucune vitrine ${ouSe} pour le moment`"
      message="Voyez les professionnels déjà présents ailleurs."
      href="/explorer/professionnels"
      libelle="Voir les professionnels"
      :voisins="voisins"
      titre-voisins="Déjà présents ailleurs"
      :vitrines="reperes.vitrines.slice(0, SECOURS_MAX)"
    />

    <section v-if="enGrand.length > 0" class="pb-12 md:pb-16" aria-labelledby="titre-villes-pays">
      <h2 id="titre-villes-pays" class="sr-only">
        Villes
      </h2>
      <ul class="m-0 grid list-none gap-x-6 gap-y-8 p-0 md:grid-cols-6">
        <li v-for="(ville, index) in enGrand" :key="ville.slug" class="group relative m-0" :class="COLONNES[place(index)]">
          <div v-if="ville.realisation" class="overflow-hidden rounded-sm bg-surface" :class="CADRES[place(index)]">
            <ExplorerImage :media="ville.realisation.image" :prioritaire="index === 0" :sizes="place(index) === 'pleine' ? '100vw' : place(index) === 'moitie' ? '(min-width: 768px) 50vw, 100vw' : '(min-width: 768px) 33vw, 100vw'" class="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100" />
          </div>
          <p class="m-0 mt-3 flex flex-wrap items-baseline gap-x-3" :class="ville.realisation ? '' : 'border-t border-encre pt-3'">
            <NuxtLink :to="ville.href" class="font-(family-name:--font-titre) leading-tight font-medium tracking-[-0.02em] text-encre no-underline decoration-2 underline-offset-8 group-hover:underline after:absolute after:inset-0 after:content-['']" :class="place(index) === 'tiers' ? 'text-(length:--fs-32)' : 'text-[clamp(2.25rem,5vw,3.5rem)]'">
              {{ ville.libelle }}
            </NuxtLink>
            <span class="text-(length:--fs-14) text-texte-secondaire">{{ libelleNombreVitrines(ville.nombre) }}</span>
          </p>
        </li>
      </ul>
    </section>

    <section v-if="autres.length > 0" class="border-t border-encre pt-5 pb-14 md:pb-20" :class="donnees.total === 0 ? 'mt-14' : ''" aria-labelledby="titre-autres-villes">
      <h2 id="titre-autres-villes" class="m-0 font-(family-name:--font-texte)! text-(length:--fs-16) font-semibold text-texte-secondaire">
        {{ enGrand.length > 0 ? 'Aussi ouvertes' : 'Les villes ouvertes' }}
      </h2>
      <ExplorerListeCategories :entrees="autres" petite />
    </section>

    <section v-if="donnees.total > 0" aria-labelledby="titre-personnes">
      <h2 id="titre-personnes" class="m-0 mb-8 text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em] text-encre">
        Les professionnels {{ ouSe }}
      </h2>
      <ExplorerListeVitrines :vitrines="vitrines" :mise="donnees.total === 1 ? 'egale' : 'cartes'" :defilement="defilement" :href-suivant="hrefSuivant" />
    </section>
  </div>
</template>
