<script setup lang="ts">
// « Comment choisir » : quatre conseils, texte fixe (aucune donnée). Rubrique sombre, lisible sans JavaScript.
const TEXTES = { surtitre: 'Avant d’écrire', titre: 'Comment choisir' } as const
const CONSEILS = [
  { titre: 'Regardez des réalisations proches', texte: 'Un site de restaurant n’est pas une application de livraison. Cherchez un projet qui ressemble au vôtre.' },
  { titre: 'Faites préciser ce qui est inclus', texte: 'Nom de domaine, hébergement, formation, textes : demandez la liste écrite.' },
  { titre: 'Fixez un délai et des étapes', texte: 'Un calendrier découpé en étapes, avec un paiement à chaque étape validée.' },
  { titre: 'Pensez à l’après', texte: 'Qui corrige une panne dans six mois, et à quel prix ? Posez la question dès le début.' },
] as const
</script>

<template>
  <section class="bg-(--nuit) py-14 text-(--sur-nuit) md:py-20" aria-labelledby="titre-choisir">
    <div class="mx-auto w-full max-w-290 px-4 md:px-6">
      <ExplorerTitreRubrique id="titre-choisir" :surtitre="TEXTES.surtitre" :titre="TEXTES.titre" sur-nuit />
      <ol class="m-0 grid list-none gap-6 p-0 md:grid-cols-2 lg:grid-cols-4">
        <li v-for="(conseil, index) in CONSEILS" :key="conseil.titre" class="m-0 border-t border-(--sur-nuit-doux) pt-4">
          <span class="font-(family-name:--font-titre) text-(length:--fs-48) leading-none text-(--sur-nuit-doux)" aria-hidden="true">{{ index + 1 }}</span>
          <p class="m-0 mt-3 font-semibold">
            {{ conseil.titre }}
          </p>
          <p class="m-0 mt-1 text-(length:--fs-14) text-(--sur-nuit-doux)">
            {{ conseil.texte }}
          </p>
        </li>
      </ol>
    </div>
  </section>
</template>
