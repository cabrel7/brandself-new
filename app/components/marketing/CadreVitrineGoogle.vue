<script setup lang="ts">
// Vitrine d'exemple jouée dans le navigateur factice de « Être trouvé » : réplique de présentation de la PAGE D'ACCUEIL de la vitrine
// publique, celle où mène le résultat Google « jesuis.pro/nom » (en-tête et navigation, présentation, prochain créneau, services à la
// une, réalisation, témoignage, pied). Mêmes classes de style et mêmes libellés que les composants réels (`VitrineNav`, `VitrineHero`,
// `VitrineServicesALaUne`, `VitrineALaUne`, `VitrineTemoignageALaUne`, `VitrinePied`).
// Aucune logique, aucun lien, aucun élément focalisable : l'illustration entière est masquée aux lecteurs d'écran par la scène
// qui la porte (`aria-hidden`). Mise en page par requêtes de conteneur : une colonne et un menu replié dans un cadre étroit, deux colonnes
// et la navigation complète dans un cadre large, comme la vraie page selon la largeur de l'écran. Tout le contenu vient de
// `VITRINE_GOOGLE_DEMO`, `SERVICES_DEMO`, `REALISATION_DEMO` et `TEMOIGNAGES_DEMO` (données fictives).
import { SERVICE_ACTIONS, SERVICE_TYPE_PASTILLES } from '#shared/services'
import { REALISATION_DEMO, SERVICES_DEMO, TEMOIGNAGES_DEMO, VITRINE_GOOGLE_DEMO as DEMO } from '~/data/landing'

const portrait = useImageLanding('medecin', 'grande')
const services = SERVICES_DEMO.map(service => ({
  ...service,
  photo: useImageLanding(service.image),
  pastille: SERVICE_TYPE_PASTILLES[service.type],
  action: SERVICE_ACTIONS[service.type].court,
}))
const realisation = { ...REALISATION_DEMO, photo: useImageLanding(REALISATION_DEMO.image) }
const temoignage = TEMOIGNAGES_DEMO[0]
const autresAvis = TEMOIGNAGES_DEMO.length - 1
const lieu = `${DEMO.ville}, ${DEMO.pays}`
</script>

<template>
  <!-- `data-nosnippet` : fausse vitrine de démonstration, exclue des extraits Google (elle reste indexée : ce n'est pas un `noindex`). -->
  <div class="vitrine" data-nosnippet>
    <div class="entete">
      <div class="entete-contenu">
        <span class="entete-nom">{{ DEMO.nom }}</span>
        <div class="entete-droite">
          <span v-for="lien in DEMO.navigation" :key="lien" class="entete-lien">{{ lien }}</span>
          <span class="bouton-nav">{{ DEMO.reserverNav }}</span>
          <span class="menu-icone"><UIcon name="i-ph-list" class="size-6" /></span>
        </div>
      </div>
    </div>

    <div class="hero">
      <div class="hero-photo">
        <div class="portrait">
          <!-- Image décorative (scène masquée aux lecteurs d'écran) : `alt=""` est écrit tel quel dans le HTML rendu.
               Sur `<NuxtImg>` seul, Vue le rend sans valeur (`alt`), que certains audits comptent comme absent ; d'où le mode `custom`. -->
          <NuxtImg v-slot="{ imgAttrs, src }" custom :src="portrait.src" :width="portrait.width" :height="portrait.height" :sizes="portrait.sizes" densities="1" format="webp">
            <img
              class="portrait-image"
              :src="src"
              :srcset="imgAttrs.srcset"
              :sizes="imgAttrs.sizes"
              alt=""
              :width="portrait.width"
              :height="portrait.height"
              loading="lazy"
              decoding="async"
            >
          </NuxtImg>
        </div>
        <div class="creneau">
          <span class="creneau-etiquette">{{ DEMO.creneau.etiquette }}</span>
          <strong class="creneau-quand">{{ DEMO.creneau.quand }}</strong>
          <span class="creneau-action">
            {{ DEMO.creneau.action }}
            <UIcon name="i-ph-caret-right" class="size-4" />
          </span>
        </div>
      </div>
      <div class="hero-texte">
        <p class="surtitre">
          {{ DEMO.metier }} · {{ DEMO.ville }}
        </p>
        <p class="accroche">
          {{ DEMO.accroche }}
        </p>
        <div class="hero-boutons">
          <span class="bouton bouton--plein">{{ DEMO.reserver }}</span>
          <span class="bouton bouton--contour">
            <UIcon name="i-ph-whatsapp-logo" class="size-5" />
            {{ DEMO.whatsapp }}
          </span>
        </div>
      </div>
    </div>

    <div class="partie partie--services">
      <div class="partie-entete">
        <div class="partie-titres">
          <p class="surtitre">
            {{ DEMO.services.surtitre }}
          </p>
          <p class="partie-titre">
            {{ DEMO.services.titre }}
          </p>
        </div>
        <span class="lien-accent lien-accent--large">
          {{ DEMO.services.tous }} ({{ services.length }})
          <UIcon name="i-ph-caret-right" class="size-4" />
        </span>
      </div>

      <!-- Rangée de cartes : la dernière dépasse dans un cadre étroit, comme sur la vitrine (défilement horizontal). -->
      <div class="rangee">
        <ul class="cartes">
          <li v-for="service in services" :key="service.titre" class="carte-service">
            <article class="carte">
              <div class="carte-visuel">
                <!-- Image décorative du cadre : `alt=""` écrit tel quel dans le HTML rendu (mode `custom`, voir plus haut). -->
                <NuxtImg v-slot="{ imgAttrs, src }" custom :src="service.photo.src" :width="service.photo.width" :height="service.photo.height" :sizes="service.photo.sizes" densities="1" format="webp">
                  <img
                    class="carte-image"
                    :src="src"
                    :srcset="imgAttrs.srcset"
                    :sizes="imgAttrs.sizes"
                    alt=""
                    :width="service.photo.width"
                    :height="service.photo.height"
                    loading="lazy"
                    decoding="async"
                  >
                </NuxtImg>
                <span class="pastille">{{ service.pastille }}</span>
              </div>
              <div class="carte-corps">
                <p class="carte-titre">
                  {{ service.titre }}
                </p>
                <p class="carte-description">
                  {{ service.description }}
                </p>
                <p class="carte-duree">
                  <UIcon name="i-ph-clock" class="size-4 icone-fixe" />
                  {{ service.duree }}
                </p>
                <div class="carte-pied">
                  <p class="carte-prix">
                    {{ service.prix }}
                  </p>
                  <span class="bouton bouton--plein bouton--petit">{{ service.action }}</span>
                </div>
              </div>
            </article>
          </li>
        </ul>
      </div>

      <span class="bouton bouton--contour bouton--large bouton--mobile">{{ DEMO.services.tous }} ({{ services.length }})</span>
    </div>

    <div class="partie">
      <div class="partie-titres">
        <p class="surtitre">
          {{ DEMO.realisation.surtitre }}
        </p>
        <p class="partie-titre">
          {{ DEMO.realisation.titre }}
        </p>
      </div>
      <article class="realisation">
        <div class="realisation-visuel">
          <NuxtImg v-slot="{ imgAttrs, src }" custom :src="realisation.photo.src" :width="realisation.photo.width" :height="realisation.photo.height" :sizes="realisation.photo.sizes" densities="1" format="webp">
            <img
              class="carte-image"
              :src="src"
              :srcset="imgAttrs.srcset"
              :sizes="imgAttrs.sizes"
              alt=""
              :width="realisation.photo.width"
              :height="realisation.photo.height"
              loading="lazy"
              decoding="async"
            >
          </NuxtImg>
        </div>
        <div class="realisation-texte">
          <p class="realisation-titre">
            {{ realisation.titre }}
          </p>
          <p class="realisation-description">
            {{ realisation.description }}
          </p>
          <span class="lien-accent">
            {{ DEMO.realisation.toutes }} ({{ realisation.total }})
            <UIcon name="i-ph-caret-right" class="size-4" />
          </span>
        </div>
      </article>
    </div>

    <div v-if="temoignage" class="partie">
      <div class="partie-titres">
        <p class="surtitre">
          {{ DEMO.temoignage.surtitre }}
        </p>
        <p class="partie-titre">
          {{ DEMO.temoignage.titre }}
        </p>
      </div>
      <figure class="temoignage">
        <blockquote class="citation">
          « {{ temoignage.citation }} »
        </blockquote>
        <figcaption>
          <span class="auteur">{{ temoignage.nom }}</span>
          <span class="fonction">{{ temoignage.contexte }}</span>
        </figcaption>
      </figure>
      <span v-if="autresAvis > 0" class="lien-accent">
        {{ DEMO.temoignage.autres }} ({{ autresAvis }})
        <UIcon name="i-ph-caret-right" class="size-4" />
      </span>
    </div>

    <div class="pied">
      <div class="pied-contenu">
        <div class="pied-grille">
          <div class="pied-colonne">
            <p class="pied-nom">
              {{ DEMO.nom }}
            </p>
            <p class="pied-texte">
              {{ DEMO.metier }}
            </p>
            <p class="pied-texte">
              {{ lieu }}
            </p>
          </div>
          <div class="pied-colonne">
            <p class="pied-titre">
              {{ DEMO.pied.navigation }}
            </p>
            <span v-for="lien in DEMO.navigation" :key="lien" class="pied-ligne">{{ lien }}</span>
          </div>
          <div class="pied-colonne">
            <p class="pied-titre">
              {{ DEMO.pied.contact }}
            </p>
            <span class="pied-ligne pied-ligne--accent">{{ DEMO.pied.contacter }}</span>
            <span class="pied-ligne">{{ DEMO.pied.email }}</span>
          </div>
        </div>
        <p class="pied-copyright">
          © {{ DEMO.pied.annee }} {{ DEMO.nom }}
        </p>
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

.vitrine p {
  margin: 0;
}

/* ---------- En-tête (VitrineNav) ---------- */
.entete {
  border-bottom: 1px solid var(--bordure);
  background: var(--fond);
}

.entete-contenu {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 4rem;
  padding-inline: 1.5rem;
}

.entete-nom {
  min-width: 0;
  font-family: var(--font-titre);
  font-size: var(--fs-16);
  font-weight: 700;
}

.entete-droite {
  display: flex;
  flex: none;
  align-items: center;
  gap: 1.5rem;
}

.entete-lien {
  display: none;
  color: var(--texte-secondaire);
  font-size: var(--fs-14);
  font-weight: 500;
}

.bouton-nav {
  display: inline-flex;
  align-items: center;
  min-height: var(--cible-tactile);
  padding: 0.5rem 1rem;
  border-radius: var(--rayon);
  background: var(--accent);
  color: var(--sur-accent);
  font-size: var(--fs-14);
  font-weight: 500;
}

.menu-icone {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--cible-tactile);
  height: var(--cible-tactile);
  margin-left: -1rem;
}

/* ---------- Présentation (VitrineHero) ---------- */
.hero {
  display: grid;
  gap: 2rem;
  padding-bottom: 3rem;
}

.hero-photo {
  position: relative;
}

.portrait {
  position: relative;
  aspect-ratio: 1;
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

.creneau {
  position: absolute;
  right: 1.5rem;
  bottom: 1rem;
  display: flex;
  flex-direction: column;
  max-width: 12rem;
  padding: 1rem;
  border: 1px solid var(--bordure);
  border-radius: var(--rayon);
  background: var(--fond);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--encre) 12%, transparent);
}

.creneau-etiquette {
  color: var(--texte-secondaire);
  font-size: var(--fs-12);
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.creneau-quand {
  font-family: var(--font-titre);
  font-size: var(--fs-20);
}

.creneau-action {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-top: 0.25rem;
  color: var(--accent-texte);
  font-size: var(--fs-14);
  font-weight: 600;
}

.hero-texte {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding-inline: 1.5rem;
}

.surtitre {
  color: var(--accent-texte);
  font-size: var(--fs-14);
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.accroche {
  font-family: var(--font-titre);
  font-size: var(--fs-32);
  font-weight: 700;
  line-height: 1.1;
}

.hero-boutons {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

.bouton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 3rem;
  padding: 0.5rem 1.5rem;
  border-radius: var(--rayon);
  font-size: var(--fs-16);
  font-weight: 500;
  text-align: center;
}

.bouton--plein {
  background: var(--accent);
  color: var(--sur-accent);
}

.bouton--contour {
  border: 1px solid var(--accent);
  color: var(--accent-texte);
}

.bouton--petit {
  flex: none;
  min-height: 2.5rem;
  padding-inline: 1rem;
  font-size: var(--fs-14);
}

.bouton--large {
  width: 100%;
}

/* ---------- Parties de contenu (services, réalisation, témoignage) ---------- */
.partie {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: 3rem 1.5rem;
}

.partie-entete {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}

.partie-titres {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.partie-titre {
  font-family: var(--font-titre);
  font-size: var(--fs-32);
  font-weight: 700;
  line-height: 1.2;
}

.lien-accent {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 0.25rem;
  min-height: var(--cible-tactile);
  color: var(--accent-texte);
  font-weight: 600;
}

.lien-accent--large {
  display: none;
}

.icone-fixe {
  flex: none;
}

/* ---------- Services à la une (VitrineServicesALaUne + ServiceCarte) ---------- */
.rangee {
  margin: -0.5rem -1.5rem 0;
  padding: 0.5rem 1.5rem;
  overflow: hidden;
}

.cartes {
  display: flex;
  gap: 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.carte-service {
  flex: none;
  width: 85%;
}

.carte {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--bordure);
  border-radius: var(--rayon-carte);
  background: var(--surface);
}

.carte-visuel {
  position: relative;
  height: 13rem;
  overflow: hidden;
  background: var(--accent-doux);
}

.carte-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.pastille {
  position: absolute;
  top: 1rem;
  left: 1rem;
  padding: 0.25rem 0.75rem;
  border-radius: 99px;
  background: var(--champ);
  color: var(--encre);
  font-size: var(--fs-14);
  font-weight: 500;
}

.carte-corps {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.5rem;
}

.carte-titre {
  font-family: var(--font-titre);
  font-size: var(--fs-24);
  font-weight: 700;
  line-height: 1.2;
}

.carte-description {
  display: -webkit-box;
  overflow: hidden;
  color: var(--texte-secondaire);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.carte-duree {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--texte-secondaire);
  font-size: var(--fs-14);
}

.carte-pied {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-top: auto;
  padding-top: 1rem;
  border-top: 1px solid var(--bordure);
}

.carte-prix {
  font-weight: 600;
}

/* ---------- Réalisation à la une (VitrineALaUne) ---------- */
.realisation {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.realisation-visuel {
  aspect-ratio: 16 / 10;
  overflow: hidden;
  border-radius: var(--rayon-carte);
  background: var(--accent-doux);
}

.realisation-texte {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.realisation-titre {
  font-family: var(--font-titre);
  font-size: var(--fs-24);
  font-weight: 700;
  line-height: 1.2;
}

.realisation-description {
  display: -webkit-box;
  max-width: 65ch;
  overflow: hidden;
  color: var(--texte-secondaire);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
}

/* ---------- Témoignage à la une (VitrineTemoignageALaUne) ---------- */
.temoignage {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin: 0;
}

.citation {
  margin: 0 0 0.75rem;
  font-family: var(--font-titre);
  font-size: var(--fs-24);
  font-weight: 700;
  line-height: 1.35;
}

.temoignage figcaption {
  display: flex;
  flex-direction: column;
}

.auteur {
  font-family: var(--font-titre);
  font-size: var(--fs-16);
  font-weight: 700;
}

.fonction {
  color: var(--texte-secondaire);
  font-size: var(--fs-14);
}

/* ---------- Pied (VitrinePied) ---------- */
.pied {
  border-top: 1px solid var(--bordure);
}

.pied-contenu {
  display: flex;
  flex-direction: column;
  gap: 2rem;
  padding: 2rem 1.5rem 1rem;
}

.pied-grille {
  display: grid;
  gap: 2rem;
}

.pied-colonne {
  display: flex;
  flex-direction: column;
}

.pied-nom {
  font-family: var(--font-titre);
  font-size: var(--fs-20);
  font-weight: 700;
}

.pied-titre {
  font-family: var(--font-titre);
  font-size: var(--fs-16);
  font-weight: 700;
}

.pied-texte {
  color: var(--texte-secondaire);
}

.pied-ligne {
  display: inline-flex;
  align-items: center;
  min-height: var(--cible-tactile);
  color: var(--texte-secondaire);
}

.pied-ligne--accent {
  color: var(--accent-texte);
  font-weight: 600;
}

.pied-copyright {
  padding-top: 0.5rem;
  border-top: 1px solid var(--bordure);
  color: var(--texte-secondaire);
  font-size: var(--fs-14);
}

/* Cadre étroit (moins large qu'un téléphone de 390 px) : marges réduites. */
@container (max-width: 26rem) {
  .entete-contenu,
  .hero-texte,
  .partie,
  .pied-contenu {
    padding-inline: 1rem;
  }

  .rangee {
    margin-inline: -1rem;
    padding-inline: 1rem;
  }
}

/* Tablette : navigation complète à la place du menu replié, cartes plus étroites, deux colonnes pour la réalisation et le pied. */
@container (min-width: 40rem) {
  .entete-contenu {
    max-width: 72rem;
    margin-inline: auto;
  }

  .entete-nom {
    font-size: var(--fs-20);
  }

  .entete-lien {
    display: inline-flex;
    align-items: center;
    min-height: var(--cible-tactile);
  }

  .menu-icone {
    display: none;
  }

  .hero {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: center;
    gap: 3rem;
    max-width: 72rem;
    margin-inline: auto;
    padding: 4rem 1.5rem;
  }

  .hero-photo {
    order: 2;
  }

  .portrait {
    aspect-ratio: 4 / 5;
    max-width: 36rem;
    margin-left: auto;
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

  .creneau {
    right: auto;
    bottom: 2rem;
    left: -2rem;
  }

  .hero-texte {
    order: 1;
    padding-inline: 0;
  }

  .accroche {
    font-size: var(--fs-48);
  }

  .hero-boutons {
    flex-direction: row;
  }

  .partie {
    width: 100%;
    max-width: 72rem;
    margin-inline: auto;
  }

  .lien-accent--large {
    display: inline-flex;
  }

  .bouton--mobile {
    display: none;
  }

  .carte-service {
    width: 45%;
  }

  .realisation {
    flex-direction: row;
    align-items: center;
    gap: 2rem;
  }

  .realisation-visuel {
    flex: none;
    width: 50%;
  }

  .pied-contenu {
    max-width: 72rem;
    margin-inline: auto;
    padding-top: 3rem;
  }

  .pied-grille {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 3rem;
  }
}

/* Cadre large : trois cartes de service côte à côte, comme la vraie page dès 1024 px. */
@container (min-width: 60rem) {
  .rangee {
    margin-inline: 0;
    padding-inline: 0;
  }

  .cartes {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .carte-service {
    width: auto;
  }
}
</style>
