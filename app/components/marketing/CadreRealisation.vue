<script setup lang="ts">
// Vitrine d'exemple « réalisation » : montrée dans le cadre collant (grand écran) ET dans chaque étape (petit écran).
// Reproduction de la partie « Réalisations · À la une » de la vitrine réelle (`ALaUne`) à la largeur d'un téléphone : mêmes classes.
import { REALISATION_DEMO } from '~/data/landing'

const TEXTES = {
  apercu: 'Exemple de vitrine',
  etiquette: 'Réalisations · exemple',
  surtitre: 'Réalisations',
  titre: 'À la une',
  tous: `Voir toutes les réalisations (${REALISATION_DEMO.total})`,
} as const

const photo = useImageLanding(REALISATION_DEMO.image)
</script>

<template>
  <!-- `data-nosnippet` : texte de démonstration, exclu des extraits Google (il reste indexé : ce n'est pas un `noindex`). -->
  <div class="cadre" data-nosnippet role="img" :aria-label="TEXTES.apercu">
    <p class="etiquette" style="--k: 0">
      {{ TEXTES.etiquette }}
    </p>
    <MarketingCadreTelephone style="--k: 1">
      <div class="flex w-full flex-col gap-6 px-6 py-12">
        <div class="flex flex-col gap-2">
          <p class="m-0 text-(length:--fs-14) font-semibold tracking-widest text-accent-texte uppercase">
            {{ TEXTES.surtitre }}
          </p>
          <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-32) leading-tight font-bold">
            {{ TEXTES.titre }}
          </p>
        </div>
        <article class="flex flex-col gap-4">
          <div class="overflow-hidden rounded-(--rayon-carte)">
            <div class="relative aspect-[16/10] w-full overflow-hidden bg-accent-doux">
              <!-- Image décorative du cadre (`role="img"` + libellé) : `alt=""` écrit tel quel dans le HTML rendu (mode `custom`, voir CadreVitrineGoogle). -->
              <NuxtImg v-slot="{ imgAttrs, src }" custom :src="photo.src" :width="photo.width" :height="photo.height" :sizes="photo.sizes" densities="1" format="webp">
                <img
                  :src="src"
                  :srcset="imgAttrs.srcset"
                  :sizes="imgAttrs.sizes"
                  alt=""
                  :width="photo.width"
                  :height="photo.height"
                  loading="lazy"
                  decoding="async"
                  class="size-full object-cover"
                >
              </NuxtImg>
            </div>
          </div>
          <div class="flex flex-col gap-3">
            <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-bold">
              {{ REALISATION_DEMO.titre }}
            </p>
            <p class="m-0 line-clamp-3 max-w-prose text-texte-secondaire">
              {{ REALISATION_DEMO.description }}
            </p>
            <span class="inline-flex min-h-(--cible-tactile) items-center gap-1 self-start font-semibold text-accent-texte">
              {{ TEXTES.tous }}
              <UIcon name="i-ph-caret-right" class="size-4" aria-hidden="true" />
            </span>
          </div>
        </article>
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
