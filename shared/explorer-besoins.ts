/**
 * Explorer v5 : configuration ÉDITORIALE de l'accueil (pas une table). « Explorer par besoin » et « Sélections » associent un projet
 * du visiteur à des domaines, catégories ou métiers de la taxonomie réelle (migration 0039). Les slugs sont vérifiés contre la taxonomie
 * par un test ; le serveur n'expose un besoin ou une sélection que si au moins une vitrine visible y répond.
 * Aucune dépendance d'exécution : importable côté serveur comme côté application.
 */

/** Nombre maximal de services récents montrés en carrousel sur l'accueil. */
export const EXPLORER_SERVICES_ACCUEIL = 12
/** Nombre de fiches qui accompagnent « À la une ». */
export const EXPLORER_VOISINES = 2
/** Dossier public des visuels de besoin (fichiers `<visuel>.webp`). */
export const EXPLORER_BESOINS_DOSSIER_VISUELS = '/explorer/besoins'

export interface BesoinExplorerConfig {
  slug: string
  libelle: string
  description: string
  /** Icône Phosphor (collection `ph`). */
  icone: string
  /** Nom de fichier de `public/explorer/besoins/`, sans extension. */
  visuel: string
  /** Slugs de domaines, catégories ou métiers comptés. Ni doublon ni ascendance entre eux : leurs nombres s'additionnent. */
  categories: readonly string[]
  /** Domaine vers lequel mène la tuile ; null = recherche (le besoin traverse plusieurs domaines). */
  domaineSlug: string | null
}

export interface SelectionExplorerConfig {
  slug: string
  titre: string
  description: string
  /** Slugs de MÉTIERS (niveau 3), dans l'ordre d'affichage. */
  metiers: readonly string[]
}

export const EXPLORER_BESOINS: readonly BesoinExplorerConfig[] = [
  {
    slug: 'lancer-ma-marque',
    libelle: 'Lancer ma marque',
    description: 'Identité visuelle, supports et communication pour vous faire reconnaître.',
    icone: 'ph:palette',
    visuel: 'design-tablette',
    categories: ['creation-design-communication'],
    domaineSlug: 'creation-design-communication',
  },
  {
    slug: 'construire-ou-renover',
    libelle: 'Construire ou rénover',
    description: 'Architectes, maçons et artisans du bâtiment pour votre maison ou votre local.',
    icone: 'ph:hard-hat',
    visuel: 'btp-maison',
    categories: ['batiment-architecture-immobilier'],
    domaineSlug: 'batiment-architecture-immobilier',
  },
  {
    slug: 'prendre-soin-de-ma-sante',
    libelle: 'Prendre soin de ma santé',
    description: 'Médecins, soignants et rééducation, au cabinet ou à domicile.',
    icone: 'ph:stethoscope',
    visuel: 'medecin-cabinet',
    categories: ['sante'],
    domaineSlug: 'sante',
  },
  {
    slug: 'etre-conseille-juridiquement',
    libelle: 'Être conseillé juridiquement',
    description: 'Avocats, notaires et juristes pour vos contrats et vos démarches.',
    icone: 'ph:scales',
    visuel: 'avocate-dossiers',
    categories: ['droit-justice'],
    domaineSlug: 'droit-justice',
  },
  {
    slug: 'creer-un-site-ou-une-application',
    libelle: 'Créer un site ou une application',
    description: 'Développeurs et agences pour votre présence en ligne.',
    icone: 'ph:code',
    visuel: 'dev-poste',
    categories: ['technologie-numerique'],
    domaineSlug: 'technologie-numerique',
  },
  {
    slug: 'organiser-un-evenement',
    libelle: 'Organiser un événement',
    description: 'Photographes, organisateurs et prestataires pour un mariage ou une fête.',
    icone: 'ph:cooking-pot',
    visuel: 'cuisine-flamme',
    categories: ['photo-video-evenementiel'],
    domaineSlug: 'photo-video-evenementiel',
  },
  {
    slug: 'm-habiller-sur-mesure',
    libelle: 'M’habiller sur mesure',
    description: 'Tailleurs, couturiers et stylistes pour une tenue qui vous ressemble.',
    icone: 'ph:scissors',
    visuel: 'couture-atelier',
    categories: ['mode-couture'],
    domaineSlug: 'mode-couture',
  },
  {
    slug: 'amenager-mon-interieur',
    libelle: 'Aménager mon intérieur',
    description: 'Architectes et menuisiers pour penser et meubler votre intérieur.',
    icone: 'ph:armchair',
    visuel: 'interieur-salon',
    categories: ['architecte', 'menuisier'],
    domaineSlug: null,
  },
  {
    slug: 'prendre-soin-de-moi',
    libelle: 'Prendre soin de moi',
    description: 'Coiffure, soins esthétiques et bien-être, au salon ou chez vous.',
    icone: 'ph:flower-lotus',
    visuel: 'coiffure-tresses',
    categories: ['bien-etre-beaute'],
    domaineSlug: 'bien-etre-beaute',
  },
]

export const EXPLORER_SELECTIONS: readonly SelectionExplorerConfig[] = [
  {
    slug: 'lancer-sa-boutique',
    titre: 'Lancer sa boutique',
    description: 'L’image, le site et la communication qu’il faut pour ouvrir au public.',
    metiers: ['graphiste', 'photographe', 'developpeur-web', 'community-manager'],
  },
  {
    slug: 'se-marier-sereinement',
    titre: 'Se marier sereinement',
    description: 'Ceux qui font un mariage réussi, de la tenue aux photos.',
    metiers: ['wedding-planner', 'photographe', 'couturier', 'coiffeur'],
  },
  {
    slug: 'faire-construire-ou-renover',
    titre: 'Faire construire ou rénover',
    description: 'Les métiers d’un chantier, du plan à l’aménagement.',
    metiers: ['architecte', 'macon', 'electricien', 'plombier', 'menuisier'],
  },
  {
    slug: 'ouvrir-son-cabinet',
    titre: 'Ouvrir son cabinet',
    description: 'Les appuis d’une installation : droit, comptabilité, conseil et site.',
    metiers: ['avocat', 'expert-comptable', 'consultant', 'developpeur-web'],
  },
]
