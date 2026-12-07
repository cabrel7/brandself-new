<script setup lang="ts">
// Vitrine d'exemple « témoignages » : montrée dans le cadre collant (grand écran) ET dans chaque étape (petit écran).
// Reproduction de la partie « Témoignages · À la une » de la vitrine réelle (`TemoignageALaUne`, autres avis déployés) à la largeur
// d'un téléphone. Les tailles utilisent les jetons de la feuille de style (la vitrine réelle cite des jetons non déclarés : voir le rapport).
import { TEMOIGNAGES_DEMO } from '~/data/landing'

const TEXTES = {
  apercu: 'Exemple de vitrine',
  etiquette: 'Témoignages · exemples fictifs',
  surtitre: 'Témoignages',
  titre: 'À la une',
  autres: `Lire d’autres avis (${TEMOIGNAGES_DEMO.length - 1})`,
} as const

const [aLaUne, ...autres] = TEMOIGNAGES_DEMO
</script>

<template>
  <!-- `data-nosnippet` : témoignages fictifs, exclus des extraits Google (ils restent indexés : ce n'est pas un `noindex`). -->
  <div class="cadre" data-nosnippet role="img" :aria-label="TEXTES.apercu">
    <p class="etiquette" style="--k: 0">
      {{ TEXTES.etiquette }}
    </p>
    <MarketingCadreTelephone style="--k: 1">
      <div v-if="aLaUne" class="flex w-full flex-col gap-6 px-6 py-12">
        <div class="flex flex-col gap-2">
          <p class="m-0 text-(length:--fs-14) font-semibold tracking-widest text-accent-texte uppercase">
            {{ TEXTES.surtitre }}
          </p>
          <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-32) leading-tight font-bold">
            {{ TEXTES.titre }}
          </p>
        </div>
        <article class="flex flex-col gap-2">
          <blockquote class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) leading-snug font-bold text-encre italic">
            « {{ aLaUne.citation }} »
          </blockquote>
          <p class="m-0 mt-2 font-(family-name:--font-titre) text-(length:--fs-20) font-bold text-encre">
            {{ aLaUne.nom }}
          </p>
          <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
            {{ aLaUne.contexte }}
          </p>
        </article>
        <span class="inline-flex min-h-(--cible-tactile) items-center gap-1 self-start font-semibold text-accent-texte">
          {{ TEXTES.autres }}
          <UIcon name="i-ph-caret-down" class="size-4" aria-hidden="true" />
        </span>
        <div class="grid gap-4">
          <div v-for="avis in autres" :key="avis.nom" class="rounded-(--rayon-carte) border border-bordure bg-surface p-4">
            <p class="m-0 text-(length:--fs-16) leading-relaxed text-encre italic">
              « {{ avis.citation }} »
            </p>
            <p class="m-0 mt-2 font-(family-name:--font-titre) text-(length:--fs-16) font-bold text-encre">
              {{ avis.nom }}
            </p>
            <p class="m-0 text-(length:--fs-14) text-texte-secondaire">
              {{ avis.contexte }}
            </p>
          </div>
        </div>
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
