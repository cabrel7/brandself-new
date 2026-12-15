<script setup lang="ts">
import { fr } from '@nuxt/ui/locale'
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { cheminPwa } from '~/utils/pwa-install'
import { SELECTEUR_AUTRE_MESSAGE, bandeauAffichable, cheminAvecMiseAJour, nouvelleVersionActivee } from '~/utils/pwa-maj'
import { MARQUE } from '#shared/brand'

/** Délai (ms) entre deux tentatives d'affichage quand un autre message occupe l'écran. */
const DELAI_NOUVELLE_TENTATIVE_MS = 2000

const miseAJourPrete = ref(false)
const bandeauVisible = ref(false)
// A1 : l'hôte d'administration n'a ni installation, ni service worker, ni message de mise à jour.
const hoteAdmin = useHoteAdmin()
const route = useRoute()

// Application installée sur l'écran d'accueil iOS : réservé au studio (jamais une vitrine ni les pages publiques).
// La barre d'état reste claire (`default`) : le contenu ne passe pas sous l'encoche.
const dansStudio = computed(() => !hoteAdmin && (route.path === '/studio' || route.path.startsWith('/studio/')))
useHead({
  meta: computed(() => dansStudio.value
    ? [
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: MARQUE.nom },
      ]
    : []),
})

function activerNouvelleVersion(): void {
  bandeauVisible.value = false
  window.location.reload()
}

let minuterie: ReturnType<typeof setInterval> | null = null

function arreterNouvelleTentative(): void {
  if (minuterie === null) return
  clearInterval(minuterie)
  minuterie = null
}

/** Affiche le message dès qu'aucun autre message n'est ouvert ; sinon réessaie (un seul message à la fois). */
function tenterAffichageBandeau(): void {
  const afficher = bandeauAffichable({
    miseAJourPrete: miseAJourPrete.value,
    autreMessageOuvert: document.querySelector(SELECTEUR_AUTRE_MESSAGE) !== null,
  })
  if (!afficher) return
  bandeauVisible.value = true
  arreterNouvelleTentative()
}

watch(miseAJourPrete, (prete) => {
  if (!prete || bandeauVisible.value) return
  tenterAffichageBandeau()
  if (!bandeauVisible.value && minuterie === null) minuterie = setInterval(tenterAffichageBandeau, DELAI_NOUVELLE_TENTATIVE_MS)
})

onBeforeUnmount(arreterNouvelleTentative)

/**
 * Détection d'une nouvelle version du service worker (maquette « PWA · Mise à jour »). Le service worker n'est
 * enregistré que sur les pages autorisées (S13-A, `cheminAutorise`) : l'écoute commence à la première page
 * autorisée visitée et n'est posée qu'une fois.
 *
 * Le contrôleur est lu à `updatefound`, avant l'activation du nouveau worker : à la toute première installation il
 * est encore nul, et ce n'est pas une mise à jour (voir `nouvelleVersionActivee`).
 */
let ecouteNouvelleVersion = false
function ecouterNouvelleVersion(): void {
  if (ecouteNouvelleVersion || !('serviceWorker' in navigator)) return
  ecouteNouvelleVersion = true
  navigator.serviceWorker.ready.then((registration) => {
    registration.addEventListener('updatefound', () => {
      const installingWorker = registration.installing
      if (!installingWorker) return
      const controleurAvantInstallation = navigator.serviceWorker.controller !== null
      installingWorker.addEventListener('statechange', () => {
        if (nouvelleVersionActivee({ controleurAvantInstallation, etat: installingWorker.state })) {
          miseAJourPrete.value = true
        }
      })
    })
  })
}

onMounted(() => {
  if (hoteAdmin) return
  watch(() => route.path, (chemin) => {
    if (cheminAvecMiseAJour(chemin)) ecouterNouvelleVersion()
  }, { immediate: true })
})
</script>

<template>
  <UApp :locale="fr">
    <NuxtRouteAnnouncer />
    <NuxtLayout>
      <!--
        Placé en bas : le haut (navigation du studio, en-tête des pages d'accueil et des tarifs) n'est jamais recouvert.
        Mobile : au-dessus de la barre de navigation basse (≈ 5 rem + zone sûre). Bureau : coin bas gauche, l'invite
        d'installation occupant le coin bas droit (elle s'efface de toute façon tant que ce message est ouvert).
      -->
      <div
        v-if="bandeauVisible && !hoteAdmin && cheminAvecMiseAJour(route.path)"
        role="status"
        data-message-ouvert
        class="fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-50 md:inset-x-auto md:bottom-4 md:left-4 md:w-96"
      >
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-(--rayon) border border-bordure bg-accent-doux px-4 py-3 shadow-lg">
          <p class="m-0 min-w-0 text-base font-semibold text-encre">Une nouvelle version est disponible.</p>
          <button
            type="button"
            class="min-h-11 shrink-0 cursor-pointer rounded-xl bg-accent px-5 text-base font-semibold text-sur-accent transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            @click="activerNouvelleVersion"
          >
            Actualiser
          </button>
        </div>
      </div>
      <NuxtPage />
      <LazyInstallPrompt v-if="!hoteAdmin && cheminPwa(route.path)" hydrate-on-idle />
    </NuxtLayout>
  </UApp>
</template>
