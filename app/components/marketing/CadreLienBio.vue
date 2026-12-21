<script setup lang="ts">
// Vitrine d'exemple « lien en bio » : montrée dans le cadre collant (grand écran) ET dans chaque étape (petit écran).
// Reproduction de la vraie page `/@nom` : les actions rapides, « Voir mes services » et « Suivez-moi » reprennent les classes
// des composants de la page réelle, mais en éléments inertes (`span`, `div`) : la vitrine d'exemple n'existe pas, donc aucun lien
// (un `href` vers une page qui répond 404 serait un lien cassé sur la page d'accueil). Le pied garde le lien réel vers la plateforme.
// `data-nosnippet` : cadre de démonstration dont le texte n'est pas le message de la page. Google l'exclut des EXTRAITS seulement ;
// le texte reste indexé (ce n'est pas un `noindex`). Aucune requête, aucun store : tout vient de LIEN_BIO_DEMO.
import { LIEN_BIO_DEMO } from '~/data/landing'

const TEXTES = { apercu: 'Exemple de vitrine', etiquette: 'Lien en bio · exemple', partager: 'Partager', suivre: 'Suivez-moi' } as const

const ICONE_SERVICES = 'i-ph-briefcase'

const portrait = useImageLanding(LIEN_BIO_DEMO.image)

// Classes écrites en entier : Tailwind ne génère pas de classe construite dynamiquement.
const COLONNES: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4' }
const colonnes = COLONNES[LIEN_BIO_DEMO.actions.length] ?? COLONNES[4]
</script>

<template>
  <div class="cadre" data-nosnippet role="img" :aria-label="TEXTES.apercu">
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
        <!-- Image décorative du cadre (`role="img"` + libellé) : `alt=""` écrit tel quel dans le HTML rendu (mode `custom`, voir CadreVitrineGoogle). -->
        <NuxtImg v-slot="{ imgAttrs, src }" custom :src="portrait.src" :width="portrait.width" :height="portrait.height" :sizes="portrait.sizes" densities="1" format="webp">
          <img
            :src="src"
            :srcset="imgAttrs.srcset"
            :sizes="imgAttrs.sizes"
            alt=""
            :width="portrait.width"
            :height="portrait.height"
            loading="lazy"
            decoding="async"
            class="size-full object-cover object-top"
          >
        </NuxtImg>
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
        <ul class="m-0 grid list-none overflow-hidden rounded-(--rayon-carte) border border-bordure bg-surface p-0" :class="colonnes">
          <li
            v-for="action in LIEN_BIO_DEMO.actions"
            :key="action.cle"
            class="flex min-h-20 flex-col items-center justify-center gap-1 border-l border-bordure px-2 py-3 text-(length:--fs-14) font-medium text-encre first:border-l-0"
          >
            <UIcon :name="action.icone" class="size-6 text-accent-texte" aria-hidden="true" />
            <span class="text-center break-words">{{ action.libelle }}</span>
          </li>
        </ul>
      </div>

      <div class="mt-8 px-6">
        <div class="flex flex-col gap-8">
          <div class="flex min-h-14 w-full items-center gap-3 rounded-(--rayon) border border-bordure bg-surface py-2 pr-4 pl-2 text-base font-semibold text-encre">
            <span class="flex size-10 shrink-0 items-center justify-center rounded-(--rayon-interne) bg-accent-doux text-encre" aria-hidden="true">
              <UIcon :name="ICONE_SERVICES" class="size-5" />
            </span>
            <span class="min-w-0 flex-1 truncate wrap-break-word">{{ LIEN_BIO_DEMO.services }}</span>
            <UIcon name="i-ph-caret-right" class="size-5 shrink-0 text-texte-secondaire" aria-hidden="true" />
          </div>

          <div class="flex flex-col gap-4">
            <p class="m-0 font-(family-name:--font-titre) text-(length:--fs-24) leading-tight font-bold text-encre">
              {{ TEXTES.suivre }}
            </p>
            <ul class="m-0 flex list-none flex-wrap gap-3 p-0">
              <li
                v-for="reseau in LIEN_BIO_DEMO.reseaux"
                :key="reseau.cle"
                class="flex size-14 items-center justify-center rounded-full border border-bordure bg-accent-doux text-accent-texte"
              >
                <UIcon :name="reseau.icone" class="size-7" aria-hidden="true" />
              </li>
            </ul>
          </div>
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
