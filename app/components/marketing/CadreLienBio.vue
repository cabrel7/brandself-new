<script setup lang="ts">
// Vitrine d'exemple « lien en bio » : montrée dans le cadre collant (grand écran) ET dans chaque étape (petit écran).
// Reproduction de la vraie page `/@nom` : les composants de présentation de la page réelle (actions rapides, liste de liens)
// sont réutilisés tels quels ; le reste (en-tête, portrait, bouton de réservation, pastilles rondes, pied) reprend leurs classes
// à l'identique. Aucune requête, aucun store : tout vient de LIEN_BIO_DEMO.
import { LIEN_BIO_DEMO, ROUTE_EXEMPLE } from '~/data/landing'

const TEXTES = { apercu: 'Exemple de vitrine', etiquette: 'Lien en bio · exemple', partager: 'Partager', suivez: 'Suivez-moi' } as const

const ICONE_SERVICES = 'i-ph-briefcase'

const portrait = useImageLanding(LIEN_BIO_DEMO.image, 780)

// La page d'exemple est inerte : les destinations ne servent qu'à rendre les mêmes composants que la vraie page.
const actions = LIEN_BIO_DEMO.actions.map(action => ({ ...action, href: ROUTE_EXEMPLE, externe: false }))
const liste = [{ slug: null, libelle: LIEN_BIO_DEMO.services, url: `${ROUTE_EXEMPLE}/services`, icone: ICONE_SERVICES }]
</script>

<template>
  <div class="cadre" role="img" :aria-label="TEXTES.apercu">
    <p class="etiquette" style="--k: 0">
      {{ TEXTES.etiquette }}
    </p>
    <MarketingCadreTelephone style="--k: 1">
      <!-- En-tête : logo et « Partager » posés sur le portrait (page gratuite : le logo est affiché). -->
      <div class="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-4 pt-4">
        <span class="inline-flex items-center rounded-full bg-fond px-4 py-2">
          <BsLogo variante="horizontal" class="h-10" />
        </span>
        <span class="inline-flex min-h-(--cible-tactile) items-center gap-2 rounded-full border border-bordure bg-fond px-4 text-(length:--fs-16) font-medium text-encre">
          <UIcon name="i-ph-share-network" class="size-5" aria-hidden="true" />
          {{ TEXTES.partager }}
        </span>
      </div>

      <div class="fondu-bas relative aspect-4/3 w-full overflow-hidden bg-accent-doux">
        <NuxtImg
          :src="portrait.src"
          :alt="portrait.alt"
          :width="portrait.width"
          :height="portrait.height"
          format="webp"
          loading="lazy"
          class="size-full object-cover object-top"
        />
      </div>

      <div class="relative z-10 -mt-16 flex flex-col items-start gap-3 px-6">
        <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-48) leading-[1.05] font-bold text-encre">
          {{ LIEN_BIO_DEMO.nom }}
        </p>
        <p class="m-0 inline-flex min-h-9 items-center gap-2 rounded-full bg-accent-doux px-4 py-1 text-(length:--fs-16) font-medium text-encre">
          <UIcon name="i-ph-map-pin" class="size-5 shrink-0 text-accent-texte" aria-hidden="true" />
          <span>{{ LIEN_BIO_DEMO.metierVille }}</span>
        </p>
      </div>

      <div class="mt-6 flex flex-col gap-4 px-6">
        <span class="flex min-h-16 w-full items-center gap-3 rounded-full bg-accent px-6 py-2 text-(length:--fs-20) leading-tight font-semibold text-sur-accent">
          <UIcon name="i-ph-calendar-check" class="size-6 shrink-0" aria-hidden="true" />
          <span class="min-w-0 flex-1 text-balance">{{ LIEN_BIO_DEMO.reserver }}</span>
          <UIcon name="i-ph-caret-right" class="size-5 shrink-0" aria-hidden="true" />
        </span>
        <VitrineLienBioActions :actions="actions" />
      </div>

      <div class="mt-8 flex flex-col gap-8 px-6">
        <VitrineLienBioReseaux :reseaux="[]" :autres="liste" />

        <div class="flex flex-col gap-4">
          <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-bold text-encre">
            {{ TEXTES.suivez }}
          </p>
          <ul class="m-0 flex list-none flex-wrap gap-3 p-0">
            <li v-for="reseau in LIEN_BIO_DEMO.reseaux" :key="reseau.cle">
              <span class="flex size-14 items-center justify-center rounded-full border border-bordure bg-accent-doux text-accent-texte">
                <UIcon :name="reseau.icone" class="size-7" aria-hidden="true" />
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div class="px-6 pt-8 pb-6">
        <VitrineLienBioPied />
      </div>
    </MarketingCadreTelephone>
  </div>
</template>

<style scoped>
.cadre {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.75rem;
  min-height: 0;
}

.etiquette {
  margin: 0;
  font-size: var(--fs-14);
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--accent-texte);
}
</style>
