<script setup lang="ts">
import { MARQUE } from '#shared/brand'
import { CHEMIN_CREER_VITRINE, CHEMIN_PROFESSIONNELS } from '~/utils/explorer-nav'
import { CHEMIN_EXEMPLE_VITRINE } from '~/utils/explorer-accueil'

// Appel aux professionnels : une bande chaude (accent doux), une photo avec l'adresse d'une vitrine, trois bénéfices, deux actions.
// La photo a ses dimensions déclarées (ratio réservé par le cadre) et un fond sombre de repli ; chargée sans différé (fichier léger,
// priorité basse) pour qu'aucun cadre vide n'apparaisse, même dans une capture pleine page ou sur réseau lent.
const TEXTES = {
  surtitre: 'Vous êtes professionnel ?',
  titre: 'Votre travail mérite d’être trouvé.',
  creer: 'Créer ma vitrine',
  voir: 'Voir des vitrines',
} as const

const BENEFICES = [
  { icone: 'i-ph-magnifying-glass', titre: 'Être trouvé sur Google', texte: 'Votre vitrine a sa propre adresse, pensée pour les moteurs de recherche.' },
  { icone: 'i-ph-images', titre: 'Être compris en un coup d’œil', texte: 'Services, réalisations et conditions au même endroit, lisibles sur téléphone.' },
  { icone: 'i-ph-calendar-check', titre: 'Être contacté ou réservé', texte: 'WhatsApp, appel ou réservation dans votre agenda, selon vos préférences.' },
] as const

const VISUEL = { url: '/explorer/besoins/dev-poste.webp', largeur: 900, hauteur: 599 } as const
const adresse = `${MARQUE.domaine}/${CHEMIN_EXEMPLE_VITRINE}`
</script>

<template>
  <section class="bg-accent-doux py-14 md:py-20" aria-labelledby="titre-appel">
    <div class="mx-auto grid w-full max-w-290 items-center gap-10 px-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-16">
      <div class="relative aspect-4/3 w-full overflow-hidden rounded-(--rayon-carte) bg-(--nuit)">
        <img :src="VISUEL.url" :width="VISUEL.largeur" :height="VISUEL.hauteur" alt="" loading="eager" fetchpriority="low" decoding="async" class="absolute inset-0 size-full object-cover">
        <p class="absolute right-4 bottom-4 left-4 m-0 flex items-center gap-2 truncate rounded-full bg-champ px-4 py-3 font-semibold text-encre">
          <UIcon name="i-ph-globe-simple" class="size-5 shrink-0 text-accent-texte" aria-hidden="true" />
          {{ adresse }}
        </p>
      </div>
      <div>
        <p class="m-0 flex items-center gap-3 text-(length:--fs-12) font-bold tracking-[0.16em] text-accent-texte uppercase">
          <span class="h-0.5 w-8 rounded-full bg-current" aria-hidden="true" />
          {{ TEXTES.surtitre }}
        </p>
        <h2 id="titre-appel" class="m-0 mt-4 font-(family-name:--font-titre) text-[clamp(1.875rem,3.6vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.02em] text-encre">
          {{ TEXTES.titre }}
        </h2>
        <ul class="m-0 mt-8 grid list-none gap-5 p-0">
          <li v-for="benefice in BENEFICES" :key="benefice.titre" class="m-0 flex gap-4">
            <span class="grid size-10 shrink-0 place-items-center rounded-(--rayon-interne) bg-fond text-accent-texte" aria-hidden="true">
              <UIcon :name="benefice.icone" class="size-5" />
            </span>
            <div>
              <p class="m-0 font-semibold text-encre">
                {{ benefice.titre }}
              </p>
              <p class="m-0 text-encre">
                {{ benefice.texte }}
              </p>
            </div>
          </li>
        </ul>
        <div class="mt-8 flex flex-col gap-3 sm:flex-row">
          <NuxtLink :to="CHEMIN_CREER_VITRINE" class="inline-flex min-h-(--cible-tactile) items-center justify-center rounded-full bg-accent px-6 font-semibold text-sur-accent no-underline transition-colors hover:bg-accent-texte">
            {{ TEXTES.creer }}
          </NuxtLink>
          <NuxtLink :to="CHEMIN_PROFESSIONNELS" class="inline-flex min-h-(--cible-tactile) items-center justify-center rounded-full border border-encre px-6 font-semibold text-encre no-underline transition-colors hover:bg-fond">
            {{ TEXTES.voir }}
          </NuxtLink>
        </div>
      </div>
    </div>
  </section>
</template>
