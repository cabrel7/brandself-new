<script setup lang="ts">
definePageMeta({ layout: 'studio' })
useSeoMeta({ title: 'Votre vitrine' })

const {
  vitrine, resume, enChargement, enErreur, absente, refresh, publicationEnCours, changerPublication,
} = useStudioVitrine()
const { etat: etatAgenda } = useStudioAgendaApercu()
const { nonLus: messagesNonLus } = useStudioMessages()
const { affichee } = useAdressePublique(() => vitrine.value?.username)

const {
  etape, definition: definitionEtape, enChargement: etapeEnChargement, enErreur: etapeEnErreur,
  ignorerEnCours, erreurIgnorer, annonce: annonceEtape, ignorer: ignorerEtape, refresh: rechargerEtape,
} = useProchaineEtape()

// Période de grâce : le bandeau passe avant la prochaine étape (un seul message à la fois).
const { abonnement, enChargement: abonnementEnChargement, enGrace } = useAbonnement()

// Explorer : l'avis de prévenance vient après la grâce et avant la prochaine étape (un seul message à la fois).
const {
  etat: etatExplorer, avisAVoir, avisEnCours, erreurAvis, marquerAvisVu,
} = useStudioExplorer()

const carteEtape = useTemplateRef<{ focusTitre: () => void }>('carteEtape')
const titreListe = useTemplateRef<HTMLHeadingElement>('titreListe')
const partageOuvert = ref(false)
// Les disponibilités sont ouvertes : le message de partage peut proposer la réservation.
const reservable = computed(() => etatAgenda.value === 'Ouvert')
// Le squelette de l'étape n'apparaît qu'après 200 ms : pas de flash sur un chargement rapide.
const { ready: squeletteEtapeVisible } = useTimeout(200, { controls: true })

async function ignorer(): Promise<void> {
  if (!(await ignorerEtape())) return
  await nextTick()
  // Étape suivante : focus sur son titre ; sinon sur le titre « Votre vitrine ».
  if (carteEtape.value) carteEtape.value.focusTitre()
  else titreListe.value?.focus()
}

function actionEtape(): void {
  if (etape.value === 'partager') partageOuvert.value = true
}

// Le panneau a pu enregistrer le partage : la carte « Partagez votre vitrine » doit alors disparaître.
watch(partageOuvert, async (ouvert) => {
  if (ouvert) return
  await rechargerEtape()
  await nextTick()
  if (!carteEtape.value && document.activeElement === document.body) titreListe.value?.focus()
})

// Blocage par l'administration (A2) : le motif est visible du professionnel seulement.
const blocage = computed(() => {
  const v = vitrine.value
  return v?.blocageAdmin ? { motif: v.blocageMotif } : null
})

const manquants = computed(() => resume.value?.manquantsPourPublier ?? [])

function pluriel(nombre: number, singulier: string, pluralise: string): string {
  return nombre > 1 ? pluralise : singulier
}

const lignes = computed(() => [
  { label: 'Profil', to: '/studio/profil', valeur: manquants.value.length === 0 ? 'Complet' : 'À compléter', recent: false },
  {
    label: 'Témoignages',
    to: '/studio/temoignages',
    valeur: (resume.value?.compteurs.temoignages ?? 0) === 0 ? 'À ajouter' : String(resume.value?.compteurs.temoignages),
    recent: false,
  },
  {
    label: 'Messages',
    to: '/studio/messages',
    valeur: messagesNonLus.value > 0 ? `${messagesNonLus.value} ${pluriel(messagesNonLus.value, 'non lu', 'non lus')}` : 'Tout est lu',
    recent: messagesNonLus.value > 0,
  },
  { label: 'Explorer', to: '/studio/explorer', valeur: valeurCourteExplorer(etatExplorer.value), recent: false },
])

const statistiques = computed(() => {
  const stats = resume.value?.statistiques7j
  if (!stats) return []
  return [
    { nombre: stats.visites, label: pluriel(stats.visites, 'visite', 'visites') },
    { nombre: stats.clics, label: pluriel(stats.clics, 'clic', 'clics') },
    { nombre: stats.reservations, label: pluriel(stats.reservations, 'réservation', 'réservations') },
  ]
})

// Un seul message de publication à la fois.
const messagePublication = ref('')
const profilIncomplet = ref(false)

async function publier(): Promise<void> {
  messagePublication.value = ''
  profilIncomplet.value = false
  const resultat = await changerPublication('publier')
  if (!resultat.ok) {
    messagePublication.value = resultat.message
    profilIncomplet.value = resultat.manquants.length > 0
  }
}
</script>

<template>
  <div>
    <div v-if="enChargement" class="flex flex-col gap-6" aria-busy="true" aria-label="Chargement de votre vitrine">
      <USkeleton class="h-16 w-full" />
      <USkeleton class="h-28 w-full" />
      <USkeleton class="h-48 w-full" />
      <USkeleton class="h-64 w-full" />
    </div>

    <UEmpty
      v-else-if="absente"
      icon="i-ph-storefront"
      title="Créons votre vitrine"
      description="Quelques informations suffisent pour mettre votre vitrine en ligne."
      :as="{ title: 'h1' }"
      :actions="[{ label: 'Créer ma vitrine', to: '/onboarding', size: 'xl' }]"
    />

    <UEmpty
      v-else-if="enErreur || !vitrine || !resume"
      icon="i-ph-warning-circle"
      title="Votre vitrine ne s’affiche pas"
      description="Nous n’avons pas pu charger votre vitrine."
      :as="{ title: 'h1' }"
      :actions="[{ label: 'Réessayer', size: 'xl', onClick: () => refresh() }]"
    />

    <div v-else class="flex flex-col gap-8 md:grid md:grid-cols-2 md:items-start md:gap-x-10">
      <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 md:col-span-2">
        <div class="min-w-0">
          <h1 class="m-0 text-(length:--fs-24) leading-tight font-semibold text-encre md:text-(length:--fs-32)">
            Bonjour {{ vitrine.prenom }}
          </h1>
          <p class="m-0 flex items-center gap-2 text-base text-texte-secondaire">
            <span class="inline-flex shrink-0 items-center" :title="vitrine.publiee ? 'En ligne' : 'Brouillon'">
              <span
                class="size-2.5 rounded-full"
                :class="vitrine.publiee ? 'bg-accent' : 'bg-texte-secondaire'"
                aria-hidden="true"
              />
              <span class="sr-only">{{ vitrine.publiee ? 'En ligne' : 'Brouillon' }}</span>
            </span>
            <span class="min-w-0 break-all">{{ affichee }}</span>
          </p>
          <p v-if="!vitrine.publiee" class="m-0 mt-1 text-(length:--fs-14) text-texte-secondaire">
            <template v-if="manquants.length > 0">
              Pour publier, complétez votre profil : {{ libelleChampsManquants(manquants) }}.
            </template>
            <template v-else>
              Pas encore publiée.
            </template>
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            :to="`/${vitrine.username}`"
            target="_blank"
            icon="i-ph-arrow-square-out"
            variant="outline"
            color="neutral"
            size="lg"
            aria-label="Voir ma vitrine"
            class="min-h-(--cible-tactile) min-w-(--cible-tactile) justify-center"
          >
            <span class="hidden sm:inline">Voir</span>
          </UButton>
          <UButton
            icon="i-ph-share-network"
            variant="outline"
            color="neutral"
            size="lg"
            aria-label="Partager ma vitrine"
            aria-haspopup="dialog"
            class="min-h-(--cible-tactile) min-w-(--cible-tactile) justify-center"
            @click="partageOuvert = true"
          >
            <span class="hidden sm:inline">Partager</span>
          </UButton>
          <template v-if="!vitrine.publiee && !blocage">
            <UButton
              v-if="manquants.length > 0"
              label="Compléter mon profil"
              to="/studio/profil"
              size="lg"
              class="min-h-(--cible-tactile) justify-center"
            />
            <UButton
              v-else
              label="Publier ma vitrine"
              size="lg"
              class="min-h-(--cible-tactile) justify-center"
              :loading="publicationEnCours"
              :disabled="publicationEnCours"
              @click="publier"
            />
          </template>
        </div>
      </header>

      <StudioVitrineBloqueeBandeau v-if="blocage" :motif="blocage.motif" />

      <div v-else-if="messagePublication" class="flex flex-col items-start gap-1 md:col-span-2">
        <p role="alert" class="message-erreur">
          <UIcon name="i-ph-warning-circle" class="size-5 shrink-0" aria-hidden="true" />
          <span>{{ messagePublication }}</span>
        </p>
        <UButton
          v-if="profilIncomplet"
          label="Compléter mon profil"
          to="/studio/profil"
          size="lg"
          variant="link"
          class="min-h-(--cible-tactile)"
        />
      </div>

      <section aria-label="Statistiques des 7 derniers jours" class="md:col-span-2">
        <BsCard>
          <dl class="m-0 grid grid-cols-3 divide-x divide-bordure">
            <div v-for="stat in statistiques" :key="stat.label" class="flex min-w-0 flex-col-reverse items-center px-2 text-center">
              <dt class="text-base text-texte-secondaire">
                {{ stat.label }}
              </dt>
              <dd class="m-0 font-(family-name:--font-titre) text-(length:--fs-32) leading-tight font-semibold text-encre">
                {{ stat.nombre }}
              </dd>
            </div>
          </dl>
          <p class="m-0 text-center text-(length:--fs-14) text-texte-secondaire">
            7 derniers jours
          </p>
        </BsCard>
      </section>

      <p class="sr-only" role="status">
        {{ annonceEtape }}
      </p>

      <!-- Un seul message à l'écran : le bandeau de grâce prime sur l'avis Explorer, puis sur la prochaine étape, et tous s'effacent quand une erreur de publication est affichée. -->
      <template v-if="!messagePublication">
        <template v-if="etapeEnChargement || abonnementEnChargement">
          <USkeleton v-if="squeletteEtapeVisible" class="h-48 w-full" aria-hidden="true" />
        </template>
        <StudioAbonnementBandeau
          v-else-if="enGrace && abonnement?.graceJusquau"
          :grace-jusquau="abonnement.graceJusquau"
        />
        <StudioExplorerAvis
          v-else-if="avisAVoir && !blocage"
          :en-cours="avisEnCours"
          :erreur="erreurAvis"
          @compris="marquerAvisVu"
        />
        <div v-else-if="etapeEnErreur" class="flex flex-col items-start gap-2">
          <p role="alert" class="message-erreur">
            <UIcon name="i-ph-warning-circle" class="size-5 shrink-0" aria-hidden="true" />
            <span>{{ MESSAGE_ETAPE_CHARGEMENT }}</span>
          </p>
          <UButton
            label="Réessayer"
            variant="outline"
            color="neutral"
            size="lg"
            class="min-h-(--cible-tactile)"
            @click="() => rechargerEtape()"
          />
        </div>
        <StudioProchaineEtape
          v-else-if="definitionEtape"
          ref="carteEtape"
          :etape="definitionEtape"
          ignorable
          :ignorer-en-cours="ignorerEnCours"
          :erreur="erreurIgnorer"
          @action="actionEtape"
          @ignorer="ignorer"
        />
      </template>

      <StudioPartageVitrine v-model:open="partageOuvert" :reservable="reservable" />

      <section aria-labelledby="titre-liste">
        <h2
          id="titre-liste"
          ref="titreListe"
          tabindex="-1"
          class="m-0 mb-2 text-(length:--fs-20) font-bold text-encre outline-none"
        >
          Votre vitrine
        </h2>
        <ul class="m-0 list-none p-0">
          <li v-for="ligne in lignes" :key="ligne.to" class="border-b border-bordure">
            <NuxtLink
              :to="ligne.to"
              class="flex min-h-14 items-center justify-between gap-3 px-1 text-base text-encre no-underline transition-colors hover:bg-surface"
            >
              <span>{{ ligne.label }}</span>
              <span class="flex items-center gap-2 text-texte-secondaire">
                <span v-if="ligne.recent" class="size-2 rounded-full bg-accent" aria-hidden="true" />
                <span v-if="ligne.valeur">{{ ligne.valeur }}</span>
                <UIcon name="i-ph-caret-right" class="size-5" aria-hidden="true" />
              </span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
