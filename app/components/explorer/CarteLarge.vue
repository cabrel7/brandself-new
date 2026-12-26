<script setup lang="ts">
import type { CarteVitrineDTO } from '#shared/dto/explorer'

// Une vitrine en large, quand la page n'en montre qu'une (`seule`) ou deux par rangée (`duo`) : le portrait d'un côté, la personne de l'autre. Le texte
// occupe la place qu'une petite carte laisserait vide. Toute la carte mène à la vitrine (lien étiré).
const props = withDefaults(defineProps<{ vitrine: CarteVitrineDTO, taille?: 'seule' | 'duo' }>(), { taille: 'duo' })

const TEXTES = { voir: 'Voir la vitrine' } as const
const seule = computed(() => props.taille === 'seule')
const situation = computed(() => [props.vitrine.metier, props.vitrine.ville].filter(Boolean).join(', '))
</script>

<template>
  <li
    class="group relative m-0 grid"
    :class="seule ? 'gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:items-center md:gap-12' : 'grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 lg:gap-6'"
  >
    <div class="aspect-4/5 self-start overflow-hidden rounded-sm bg-surface">
      <ExplorerPortrait
        :vitrine="vitrine"
        :sizes="seule ? '(min-width: 768px) 42vw, 100vw' : '(min-width: 1024px) 220px, (min-width: 768px) 20vw, 40vw'"
        class="transition-transform duration-500 ease-out group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
    </div>
    <div class="min-w-0" :class="seule ? '' : 'self-center'">
      <p class="m-0 font-(family-name:--font-titre) leading-[1.08] font-medium tracking-[-0.02em] text-balance wrap-break-word text-encre" :class="seule ? 'text-[clamp(2.25rem,5vw,4rem)]' : 'text-[clamp(1.375rem,2.6vw,2rem)]'">
        {{ vitrine.nomAffiche }}
      </p>
      <p class="m-0 mt-2 font-medium text-encre">
        {{ situation }}
      </p>
      <p v-if="vitrine.accroche" class="m-0 mt-3 max-w-[44ch] text-texte-secondaire" :class="seule ? 'text-(length:--fs-20)' : 'line-clamp-4'">
        {{ vitrine.accroche }}
      </p>
      <NuxtLink :to="`/${vitrine.username}`" class="mt-1 inline-flex min-h-(--cible-tactile) items-center font-semibold text-accent-texte underline underline-offset-4 after:absolute after:inset-0 after:content-['']">
        {{ TEXTES.voir }}<span class="sr-only"> : {{ vitrine.nomAffiche }}</span>
      </NuxtLink>
    </div>
  </li>
</template>
