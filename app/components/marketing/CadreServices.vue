<script setup lang="ts">
// Vitrine d'exemple « services » : montrée dans le cadre collant (grand écran) ET dans chaque étape (petit écran).
// Reproduction de la partie « Services · à la une » de la vitrine réelle (`ServicesALaUne` + `ServiceCarte`) à la largeur d'un téléphone :
// mêmes classes, mêmes libellés (types et actions viennent de `#shared/services`). Aucune requête : tout vient de SERVICES_DEMO.
import { SERVICE_ACTIONS, SERVICE_TYPE_PASTILLES } from '#shared/services'
import { SERVICES_DEMO } from '~/data/landing'

const TEXTES = {
  apercu: 'Exemple de vitrine',
  etiquette: 'Services · exemple',
  surtitre: 'Services · à la une',
  titre: 'Ce que je propose',
} as const

// Affichée sur 342 px de large : version à 2 fois la densité.
const LARGEUR_VISUEL_PX = 684

const services = SERVICES_DEMO.map(service => ({
  ...service,
  photo: useImageLanding(service.image, LARGEUR_VISUEL_PX),
  pastille: SERVICE_TYPE_PASTILLES[service.type],
  action: SERVICE_ACTIONS[service.type].court,
}))

const libelleTous = `Voir tous les services (${services.length})`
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

        <!-- Rangée de cartes : la deuxième dépasse, comme sur la vitrine (défilement horizontal). -->
        <div class="-mx-6 -mt-2 overflow-hidden px-6 py-2">
          <ul class="m-0 flex list-none gap-4 p-0">
            <li v-for="service in services" :key="service.titre" class="w-[85%] shrink-0">
              <article class="relative flex h-full flex-col overflow-hidden rounded-(--rayon-carte) border border-bordure bg-surface">
                <div class="relative">
                  <div class="relative h-52 w-full overflow-hidden bg-accent-doux">
                    <!-- Image décorative du cadre (`role="img"` + libellé) : `alt=""` écrit tel quel dans le HTML rendu (mode `custom`, voir CadreVitrineGoogle). -->
                    <NuxtImg v-slot="{ imgAttrs, src }" custom :src="service.photo.src" :width="service.photo.width" :height="service.photo.height" format="webp">
                      <img
                        :src="src"
                        :srcset="imgAttrs.srcset"
                        :sizes="imgAttrs.sizes"
                        alt=""
                        :width="service.photo.width"
                        :height="service.photo.height"
                        loading="lazy"
                        class="size-full object-cover"
                      >
                    </NuxtImg>
                  </div>
                  <span class="absolute top-4 left-4 rounded-full bg-champ px-3 py-1 text-(length:--fs-14) font-medium text-encre">
                    {{ service.pastille }}
                  </span>
                </div>
                <div class="flex flex-1 flex-col gap-3 p-6">
                  <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-bold">
                    {{ service.titre }}
                  </p>
                  <p class="m-0 line-clamp-2 text-texte-secondaire">
                    {{ service.description }}
                  </p>
                  <p class="m-0 flex items-center gap-2 text-(length:--fs-14) text-texte-secondaire">
                    <UIcon name="i-ph-clock" class="size-4 shrink-0" aria-hidden="true" />
                    {{ service.duree }}
                  </p>
                  <div class="mt-auto flex items-center justify-between gap-4 border-t border-bordure pt-4">
                    <p class="m-0 font-semibold">
                      {{ service.prix }}
                    </p>
                    <UButton size="lg" class="relative shrink-0">
                      {{ service.action }}
                    </UButton>
                  </div>
                </div>
              </article>
            </li>
          </ul>
        </div>

        <UButton variant="outline" block>
          {{ libelleTous }}
        </UButton>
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
