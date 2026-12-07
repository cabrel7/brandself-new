<script setup lang="ts">
// Fenêtre sur une vitrine d'exemple : la vraie page à la largeur d'un téléphone (390 px), à la largeur du cadre.
// Petit écran : la page entière, à la suite des étapes, sans réduction. Grand écran : la hauteur du cadre collant, coupée en douceur en bas.
// Le contenu est inerte (aucun lien, aucun bouton ne prend le focus) : c'est une image de la vitrine, pas la vitrine.
</script>

<template>
  <!-- `data-nosnippet` : le contenu de la fenêtre est une démonstration, exclu des extraits Google (il reste indexé : ce n'est pas un `noindex`). -->
  <div class="fenetre" data-nosnippet>
    <div class="cadrage">
      <div class="page bg-fond text-encre" inert>
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.fenetre {
  position: relative;
  overflow: hidden;
  border: 1px solid var(--bordure);
  border-radius: var(--rayon-carte);
  background: var(--fond);
}

/* Petit écran et tablette : la page occupe la largeur du cadre (390 px au plus), sans réduction. Aucun texte n'est rétréci :
   la taille lue à l'écran est celle de la vraie vitrine. */
.page {
  position: relative;
  width: 100%;
  max-width: 390px;
  margin-inline: auto;
  pointer-events: none;
  user-select: none;
}

@media (min-width: 60.0625rem) {
  /* Cadre collant à hauteur fixe : `zoom` réduit la page (et sa hauteur) à 0,86, le plus petit texte (14 px) reste lu à 12 px. */
  .fenetre {
    flex: 1;
    min-height: 0;
  }

  .page {
    width: 390px;
    zoom: 0.86;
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
