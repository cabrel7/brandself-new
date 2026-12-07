<script setup lang="ts">
// Vitrine d'exemple jouée dans le navigateur factice de « Être trouvé » : réplique de présentation de la page publique
// « lien en bio » (portrait fondu, nom, métier et ville, réservation, actions rapides, prochain créneau, liens).
// Aucune logique, aucun lien, aucun élément focalisable : l'illustration entière est masquée aux lecteurs d'écran par la scène
// qui la porte (`aria-hidden`). Mise en page par requêtes de conteneur : une colonne dans un cadre étroit, deux dans un cadre large,
// comme la vraie page selon la largeur de l'écran. Tout le contenu vient de `VITRINE_GOOGLE_DEMO` (données fictives).
import { SERVICES_DEMO, VITRINE_GOOGLE_DEMO as DEMO } from '~/data/landing'

const LARGEUR_PORTRAIT = 720

const portrait = useImageLanding('medecin', LARGEUR_PORTRAIT)
const serviceCreneau = SERVICES_DEMO[0]?.titre ?? null
</script>

<template>
  <!-- `data-nosnippet` : fausse vitrine de démonstration, exclue des extraits Google (elle reste indexée : ce n'est pas un `noindex`). -->
  <div class="vitrine" data-nosnippet>
    <div class="page">
      <div class="entete">
        <span class="partager">
          <UIcon name="i-ph-share-network" class="size-5" />
          {{ DEMO.partager }}
        </span>
      </div>

      <div class="colonne colonne--identite">
        <div class="portrait">
          <!-- Image décorative (scène masquée aux lecteurs d'écran) : `alt=""` est écrit tel quel dans le HTML rendu.
               Sur `<NuxtImg>` seul, Vue le rend sans valeur (`alt`), que certains audits comptent comme absent ; d'où le mode `custom`. -->
          <NuxtImg v-slot="{ imgAttrs, src }" custom :src="portrait.src" :width="portrait.width" :height="portrait.height" format="webp">
            <img
              class="portrait-image"
              :src="src"
              :srcset="imgAttrs.srcset"
              :sizes="imgAttrs.sizes"
              alt=""
              :width="portrait.width"
              :height="portrait.height"
              loading="lazy"
            >
          </NuxtImg>
        </div>
        <div class="identite">
          <p class="nom">
            {{ DEMO.nom }}
          </p>
          <p class="metier">
            <UIcon name="i-ph-map-pin" class="size-5 icone-accent" />
            <span>{{ DEMO.metierVille }}</span>
          </p>
          <p class="accroche">
            {{ DEMO.accroche }}
          </p>
          <span class="filet" />
        </div>

        <div class="reservation">
          <span class="bouton-principal">
            <UIcon name="i-ph-calendar-check" class="size-6 bouton-icone" />
            <span class="bouton-libelle">{{ DEMO.reserver }}</span>
            <UIcon name="i-ph-caret-right" class="size-5 bouton-icone" />
          </span>
          <ul class="actions">
            <li v-for="action in DEMO.actions" :key="action.libelle">
              <UIcon :name="action.icone" class="size-6 icone-accent" />
              <span>{{ action.libelle }}</span>
            </li>
          </ul>
        </div>
      </div>

      <div class="colonne colonne--contenu">
        <div class="creneau">
          <span class="creneau-icone">
            <UIcon name="i-ph-calendar-dots" class="size-6" />
          </span>
          <div class="creneau-texte">
            <p class="creneau-etiquette">
              {{ DEMO.creneau.etiquette }}
            </p>
            <p class="creneau-quand">
              {{ DEMO.creneau.quand }}
            </p>
            <p v-if="serviceCreneau" class="creneau-service">
              {{ serviceCreneau }}
            </p>
          </div>
          <span class="creneau-action">{{ DEMO.creneau.action }}</span>
        </div>

        <ul class="liens">
          <li v-for="lien in DEMO.liens" :key="lien.libelle" class="lien">
            <span class="lien-pastille" :class="{ 'lien-pastille--whatsapp': lien.whatsapp }">
              <UIcon :name="lien.icone" class="size-5" />
            </span>
            <span>{{ lien.libelle }}</span>
          </li>
        </ul>

        <div class="suivre">
          <p class="suivre-titre">
            {{ DEMO.suivre.titre }}
          </p>
          <ul class="reseaux">
            <li v-for="icone in DEMO.suivre.icones" :key="icone">
              <UIcon :name="icone" class="size-7" />
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.vitrine {
  container-type: inline-size;
  background: var(--fond);
  color: var(--encre);
  text-align: left;
}

.page {
  position: relative;
  padding-bottom: 2rem;
}

.entete {
  position: absolute;
  inset: 0 0 auto;
  z-index: 2;
  display: flex;
  justify-content: flex-end;
  padding: 1rem 1rem 0;
}

.partager {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: var(--cible-tactile);
  padding-inline: 1rem;
  border: 1px solid var(--bordure);
  border-radius: 99px;
  background: var(--fond);
  font-size: var(--fs-16);
  font-weight: 500;
}

.colonne {
  display: flex;
  flex-direction: column;
}

.colonne--contenu {
  gap: 2rem;
  margin-top: 2rem;
  padding-inline: 1.5rem;
}

/* Portrait fondu vers le fond : masque d'opacité, comme la vraie page. */
.portrait {
  position: relative;
  aspect-ratio: 5 / 4;
  overflow: hidden;
  background: var(--accent-doux);
  /* Fondu court : seuls les bords se fondent (mêmes valeurs que `fondu-bas` de main.css), le portrait reste net. */
  -webkit-mask-image: linear-gradient(to bottom, var(--encre) 86%, transparent 100%);
  mask-image: linear-gradient(to bottom, var(--encre) 86%, transparent 100%);
}

.portrait-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 50% 15%;
}

.identite {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
  margin-top: -4rem;
  padding-inline: 1.5rem;
}

.nom {
  margin: 0;
  font-family: var(--font-titre);
  font-size: var(--fs-48);
  font-weight: 700;
  line-height: 1.05;
}

.metier {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.25rem;
  margin: 0;
  padding: 0.25rem 1rem;
  border-radius: 99px;
  background: var(--accent-doux);
  font-size: var(--fs-16);
  font-weight: 500;
}

.icone-accent {
  flex: none;
  color: var(--accent-texte);
}

.accroche {
  margin: 0;
  color: var(--texte-secondaire);
  font-size: var(--fs-20);
  line-height: 1.35;
}

.filet {
  width: 3rem;
  height: 2px;
  background: var(--accent);
}

.reservation {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  margin-top: 1.5rem;
  padding-inline: 1.5rem;
}

.bouton-principal {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 4rem;
  padding: 0.5rem 1.5rem;
  border-radius: 99px;
  background: var(--accent);
  color: var(--sur-accent);
  font-size: var(--fs-20);
  font-weight: 600;
  line-height: 1.2;
}

.bouton-icone {
  flex: none;
}

.bouton-libelle {
  flex: 1;
  min-width: 0;
}

.actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--bordure);
  border-radius: var(--rayon-carte);
  background: var(--surface);
  list-style: none;
}

.actions li {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  min-height: 5rem;
  padding: 0.75rem 0.5rem;
  font-size: var(--fs-14);
  font-weight: 500;
  text-align: center;
}

.actions li + li {
  border-left: 1px solid var(--bordure);
}

.creneau {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem;
  border: 1px solid var(--bordure);
  border-radius: var(--rayon-carte);
  background: var(--surface);
}

.creneau-icone {
  display: none;
  flex: none;
  place-items: center;
  width: 3rem;
  height: 3rem;
  border-radius: var(--rayon-interne);
  background: var(--accent-doux);
  color: var(--accent-texte);
}

.creneau-texte {
  flex: 1;
  min-width: 0;
}

.creneau-texte p {
  margin: 0;
}

.creneau-etiquette,
.creneau-service {
  overflow: hidden;
  color: var(--texte-secondaire);
  font-size: var(--fs-14);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.creneau-quand {
  font-family: var(--font-titre);
  font-size: var(--fs-20);
  font-weight: 700;
  line-height: 1.2;
}

.creneau-action {
  display: inline-flex;
  flex: none;
  align-items: center;
  min-height: var(--cible-tactile);
  padding-inline: 1.25rem;
  border: 1px solid var(--accent);
  border-radius: 99px;
  color: var(--accent-texte);
  font-size: var(--fs-16);
  font-weight: 600;
}

.liens {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.lien {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-height: 3.5rem;
  padding: 0.5rem 1rem 0.5rem 0.5rem;
  border: 1px solid var(--bordure);
  border-radius: var(--rayon);
  background: var(--surface);
  font-weight: 600;
}

.lien-pastille {
  display: grid;
  flex: none;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: var(--rayon-interne);
  background: var(--accent-doux);
}

.lien-pastille--whatsapp {
  background: var(--marque-whatsapp);
  color: var(--sur-marque);
}

.suivre {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.suivre-titre {
  margin: 0;
  font-family: var(--font-titre);
  font-size: var(--fs-24);
  font-weight: 700;
  line-height: 1.2;
}

.reseaux {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.reseaux li {
  display: grid;
  place-items: center;
  width: 3.5rem;
  height: 3.5rem;
  border: 1px solid var(--bordure);
  border-radius: 50%;
  background: var(--accent-doux);
  color: var(--accent-texte);
}

/* Cadre étroit (moins large qu'un téléphone de 390 px) : marges réduites pour que le bouton de réservation tienne sur une ligne. */
@container (max-width: 26rem) {
  .identite,
  .reservation,
  .colonne--contenu {
    padding-inline: 1rem;
  }

  .bouton-principal {
    padding-inline: 1rem;
  }
}

/* Comme la vraie page : la pastille d'icône du créneau n'apparaît que lorsqu'il y a la place (sm). */
@container (min-width: 30rem) {
  .creneau-icone {
    display: grid;
  }
}

/* Cadre large : deux colonnes (identité et réservation / prochain créneau et liens), comme la vraie page dès 768 px. */
@container (min-width: 40rem) {
  .page {
    display: grid;
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    align-items: start;
    column-gap: 3rem;
    padding: 0 2rem 2rem;
  }

  .entete {
    padding: 1.5rem 2rem 0;
  }

  /* Le bouton « Partager » est posé au-dessus de la colonne de droite : on lui laisse sa hauteur. */
  .colonne--contenu {
    margin-top: 5.75rem;
    padding-inline: 0;
  }

  .portrait {
    aspect-ratio: 1;
    /* Quatre bords : haut 5 %, bas 14 %, côtés 7 % (mêmes valeurs que `fondu-cotes` de main.css). */
    -webkit-mask-image:
      linear-gradient(to bottom, transparent 0, var(--encre) 5%, var(--encre) 86%, transparent 100%),
      linear-gradient(to right, transparent 0, var(--encre) 7%, var(--encre) 93%, transparent 100%);
    mask-image:
      linear-gradient(to bottom, transparent 0, var(--encre) 5%, var(--encre) 86%, transparent 100%),
      linear-gradient(to right, transparent 0, var(--encre) 7%, var(--encre) 93%, transparent 100%);
    -webkit-mask-composite: source-in;
    mask-composite: intersect;
  }

  .identite,
  .reservation {
    padding-inline: 0;
  }
}
</style>
