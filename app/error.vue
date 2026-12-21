<script setup lang="ts">
import type { NuxtError } from '#app'
import { TITRES_404, natureErreur404 } from '#shared/seo'

const props = defineProps<{ error: NuxtError }>()

const HTTP_NOT_FOUND = 404

const route = useRoute()

/** `url` n'est pas typée sur NuxtError, mais le serveur l'ajoute à l'erreur rendue (chemin + query demandés). */
function adresseDe(erreur: NuxtError): string | null {
  return 'url' in erreur && typeof erreur.url === 'string' ? erreur.url : null
}
const introuvable = computed(() => props.error.statusCode === HTTP_NOT_FOUND)
// Adresse demandée : celle de l'erreur rendue côté serveur (la route courante est alors celle de l'erreur), sinon la route.
const nature = computed(() => natureErreur404(adresseDe(props.error) ?? route.path))
const titre = computed(() => (introuvable.value ? TITRES_404[nature.value] : 'Un incident est survenu.'))
const message = computed(() => {
  if (!introuvable.value) return 'Cela vient de nous, pas de vous. Réessayez dans un instant.'
  return nature.value === 'vitrine'
    ? "L'adresse est peut-être mal écrite, ou la vitrine n'est pas encore en ligne."
    : "L'adresse est peut-être mal écrite, ou cette page n'existe plus."
})

useSeoMeta({ title: () => titre.value, robots: 'noindex' })

async function retourner(): Promise<void> {
  await clearError({ redirect: '/' })
}
</script>

<template>
  <main class="mx-auto flex min-h-screen w-full max-w-120 flex-col items-start justify-center gap-4 px-6">
    <span class="flex size-16 items-center justify-center rounded-full bg-accent-doux text-accent">
      <UIcon :name="introuvable ? 'i-ph-magnifying-glass' : 'i-ph-warning-circle'" class="size-8" />
    </span>
    <h1 class="font-(family-name:--font-titre) text-(length:--fs-32) leading-[1.15] font-bold">{{ titre }}</h1>
    <p class="text-texte-secondaire">{{ message }}</p>
    <UButton @click="retourner">Retourner à l'accueil</UButton>
  </main>
</template>
