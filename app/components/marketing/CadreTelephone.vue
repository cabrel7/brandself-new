<script setup lang="ts">
// Fenêtre sur une vitrine d'exemple : la vraie page à la largeur d'un téléphone (390 px), réduite pour tenir dans le cadre.
// Petit écran : la page entière, à la suite des étapes. Grand écran : la hauteur du cadre collant, coupée en douceur en bas.
// Le contenu est inerte (aucun lien, aucun bouton ne prend le focus) : c'est une image de la vitrine, pas la vitrine.
</script>

<template>
  <div class="fenetre">
    <div class="cadrage">
      <div class="page bg-fond text-encre" inert>
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.fenetre {
  --echelle: 0.74;

  position: relative;
  overflow: hidden;
  border: 1px solid var(--bordure);
  border-radius: var(--rayon-carte);
  background: var(--fond);
}

/* Largeur d'un téléphone : la page garde ses proportions réelles, `zoom` la réduit et rétrécit aussi sa hauteur. */
.page {
  position: relative;
  width: 390px;
  margin-inline: auto;
  zoom: var(--echelle);
  pointer-events: none;
  user-select: none;
}

@media (max-width: 23.5rem) {
  .fenetre {
    --echelle: 0.62;
  }
}

@media (min-width: 60.0625rem) {
  .fenetre {
    --echelle: 0.68;

    flex: 1;
    min-height: 0;
  }

  /* Masque d'opacité, jamais une couleur composée. */
  .cadrage {
    position: absolute;
    inset: 0;
    overflow: hidden;
    -webkit-mask-image: linear-gradient(to bottom, var(--encre) 88%, transparent 100%);
    mask-image: linear-gradient(to bottom, var(--encre) 88%, transparent 100%);
  }
}
</style>
