<script setup lang="ts">
const route = useRoute()
const username = String(route.params.username)

const [vitrine, { reponse, erreur }] = await Promise.all([usePublicVitrine(username), usePublicRealisations(username)])

if (erreur.value) throw erreurPagePublique(erreur.value)
// Une page n'existe que si elle a du contenu : sans réalisation visible, 404.
if (!reponse.value || reponse.value.total === 0) throw erreurPagePublique({ statusCode: 404 })

const realisations = computed(() => reponse.value?.realisations ?? [])

useSeoVitrine({ vitrine: vitrine.value, page: 'realisations', titresRealisations: realisations.value.map(r => r.titre) })

const fil = computed(() => [{ label: 'Accueil', to: `/${vitrine.value.username}` }, { label: 'Réalisations' }])
</script>

<template>
  <VitrineCadre :vitrine="vitrine">
    <div class="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-8 md:py-12">
      <div class="flex flex-col gap-4">
        <UBreadcrumb :items="fil" />
        <h1 class="font-(family-name:--font-titre) text-(length:--fs-32) leading-[1.1] font-bold md:text-(length:--fs-48)">
          Réalisations de {{ vitrine.nomAffiche }}
        </h1>
      </div>
      <ul class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="realisation in realisations" :key="realisation.slug">
          <RealisationCarte :realisation="realisation" :username="vitrine.username" />
        </li>
      </ul>
    </div>
  </VitrineCadre>
</template>
