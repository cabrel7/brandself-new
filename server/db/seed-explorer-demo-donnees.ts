// Explorer v5 : vitrines FICTIVES de démonstration (dev/local uniquement, à vider avant le lancement : `pnpm db:seed:explorer:vider`).
// Personnes, textes et prix inventés ; photos : server/db/seed-images (auteur, source et licence de chacune dans CREDITS.md). Les personnes
// photographiées ne sont pas les professionnels décrits ici.
// Règles tenues par tests/unit/explorer-seed-demo-donnees.test.ts : 3 à 6 services et 3 à 6 réalisations illustrés par vitrine, une photo ne
// sert qu'à UNE vitrine, les 13 domaines et les 7 pays sont couverts, « sur devis » reste minoritaire.
// Limites assumées : la base n'accepte que XAF, EUR et USD. Les prix de Côte d'Ivoire, du Sénégal et du Bénin sont donc en XAF alors que leur monnaie
// est le XOF (même valeur) ; « dès » n'est pas modélisé ; quelques métiers (traiteur, maroquinier…) manquent à la taxonomie (`metierSlug: null`).

export type PaysDemo = 'CM' | 'CI' | 'SN' | 'GA' | 'CG' | 'BJ' | 'FR'
export type DeviseDemo = 'XAF' | 'EUR'

export interface ServiceDemo {
  cle: string
  titre: string
  /** Fichier de server/db/seed-images, sans extension. */
  image: string
  /** Prix dans l'unité courante de la devise du pays (francs, euros) ; 0 = gratuit ; null = sur devis. */
  prix: number | null
  /** Durée en minutes (60 par défaut) ; ignorée pour un service sur devis. */
  duree?: number
  description: string
}

export interface RealisationDemo {
  cle: string
  titre: string
  image: string
}

export interface ProfessionnelDemo {
  id: string
  titre: 'dr' | null
  prenom: string
  nom: string
  metier: string
  /** Slug d'un métier (niveau 3) de la taxonomie ; null quand elle n'a pas encore ce métier. */
  metierSlug: string | null
  ville: string
  villeSlug: string
  pays: PaysDemo
  /** Fichier de server/db/seed-images, sans extension. */
  photo: string
  accroche: string
  services: readonly ServiceDemo[]
  realisations: readonly RealisationDemo[]
}

export interface VilleDemo {
  pays: PaysDemo
  slug: string
  libelle: string
}

export const FUSEAUX_DEMO: Record<PaysDemo, string> = {
  CM: 'Africa/Douala',
  CI: 'Africa/Abidjan',
  SN: 'Africa/Dakar',
  GA: 'Africa/Libreville',
  CG: 'Africa/Brazzaville',
  BJ: 'Africa/Porto-Novo',
  FR: 'Europe/Paris',
}

export const DEVISES_DEMO: Record<PaysDemo, DeviseDemo> = { CM: 'XAF', CI: 'XAF', SN: 'XAF', GA: 'XAF', CG: 'XAF', BJ: 'XAF', FR: 'EUR' }

/** Pays que la migration 0039 n'ouvre pas à Explorer et que la démonstration utilise. */
export const PAYS_A_OUVRIR_DEMO: readonly PaysDemo[] = ['FR']

/** Villes absentes du référentiel de la migration 0039 (aucune ville française n'y figure). */
export const VILLES_DEMO: readonly VilleDemo[] = [
  { pays: 'FR', slug: 'paris', libelle: 'Paris' },
  { pays: 'FR', slug: 'lyon', libelle: 'Lyon' },
  { pays: 'FR', slug: 'marseille', libelle: 'Marseille' },
  { pays: 'FR', slug: 'toulouse', libelle: 'Toulouse' },
  { pays: 'FR', slug: 'bordeaux', libelle: 'Bordeaux' },
  { pays: 'FR', slug: 'lille', libelle: 'Lille' },
  { pays: 'FR', slug: 'nantes', libelle: 'Nantes' },
  { pays: 'FR', slug: 'strasbourg', libelle: 'Strasbourg' },
]

// L'ordre du tableau est celui des « nouveautés » (la première est la plus récente) : pays et domaines y alternent.
export const PROFESSIONNELS_DEMO: readonly ProfessionnelDemo[] = [
  {
    id: 'yannick', titre: null, prenom: 'Yannick', nom: 'Ebongue', metier: 'Photographe', metierSlug: 'photographe', ville: 'Douala', villeSlug: 'douala', pays: 'CM', photo: 'photo-portrait',
    accroche: 'Portraits d’entreprise, reportages et mariages. Studio à Bonapriso, déplacements dans tout le Littoral.',
    services: [
      { cle: 'portrait', titre: 'Portrait professionnel en studio', image: 'photo-studio', prix: 45_000, description: 'Une heure de séance, dix photos retouchées.' },
      { cle: 'mariage', titre: 'Reportage de mariage', image: 'mariage-tradition', prix: 250_000, duree: 600, description: 'De la préparation à la soirée, galerie privée en ligne.' },
      { cle: 'reportage', titre: 'Reportage pour une entreprise ou une ONG', image: 'photo-terrain', prix: 120_000, duree: 240, description: 'Une demi-journée sur place, quarante photos légendées.' },
    ],
    realisations: [
      { cle: 'studio', titre: 'Séance portrait en studio pour une créatrice', image: 'photo-studio' },
      { cle: 'mariage', titre: 'Mariage civil et religieux à Bonanjo', image: 'mariage-couple' },
      { cle: 'book', titre: 'Premier book d’une comédienne', image: 'mode-pose' },
      { cle: 'terrain', titre: 'Reportage en extérieur pour une ONG', image: 'photo-terrain' },
    ],
  },
  {
    id: 'aminata', titre: null, prenom: 'Aminata', nom: 'Coulibaly', metier: 'Styliste', metierSlug: 'styliste', ville: 'Abidjan', villeSlug: 'abidjan', pays: 'CI', photo: 'styliste-portrait',
    accroche: 'Pièces uniques en pagne tissé et en wax, pour la ville comme pour les grandes occasions. Showroom à Cocody.',
    services: [
      { cle: 'piece', titre: 'Création d’une pièce sur mesure', image: 'styliste-mesure', prix: 85_000, duree: 90, description: 'Dessin, choix du tissu et trois essayages.' },
      { cle: 'dot', titre: 'Garde-robe de dot', image: 'styliste-malle', prix: 350_000, duree: 120, description: 'Tenues coordonnées pour les mariés et leurs proches.' },
      { cle: 'defile', titre: 'Collection pour un défilé', image: 'styliste-defile', prix: null, description: 'De la planche d’inspiration à l’habillage en coulisses.' },
      { cle: 'conseil', titre: 'Conseil en image', image: 'styliste-tunique', prix: 25_000, description: 'Couleurs, coupes et accessoires qui vous vont.' },
    ],
    realisations: [
      { cle: 'corail', titre: 'Ensemble mère et fille, perles de corail', image: 'styliste-duo' },
      { cle: 'defile', titre: 'Robe du soir présentée en défilé', image: 'styliste-defile' },
      { cle: 'demoiselles', titre: 'Tenues de quarante demoiselles d’honneur', image: 'styliste-tunique' },
    ],
  },
  {
    id: 'claire', titre: null, prenom: 'Claire', nom: 'Vasseur', metier: 'Consultante en organisation', metierSlug: 'consultant', ville: 'Lyon', villeSlug: 'lyon', pays: 'FR', photo: 'conseil-portrait',
    accroche: 'J’aide les petites équipes à mieux travailler ensemble : réunions utiles, rôles clairs, outils simples.',
    services: [
      { cle: 'diagnostic', titre: 'Diagnostic d’équipe', image: 'conseil-salle', prix: 890, duree: 240, description: 'Entretiens individuels et restitution avec trois priorités.' },
      { cle: 'atelier', titre: 'Atelier « des réunions utiles »', image: 'conseil-atelier', prix: 650, duree: 180, description: 'Une demi-journée avec toute l’équipe, règles adoptées sur place.' },
      { cle: 'suivi', titre: 'Suivi mensuel à distance', image: 'conseil-ordinateur', prix: 240, duree: 90, description: 'Un point en visio et un compte rendu d’actions.' },
    ],
    realisations: [
      { cle: 'demenagement', titre: 'Réaménagement des espaces d’une agence de 25 personnes', image: 'conseil-salon' },
      { cle: 'seminaire', titre: 'Séminaire de rentrée d’une association', image: 'conseil-briques' },
      { cle: 'comite', titre: 'Nouveau rythme de comité pour une PME', image: 'conseil-salle' },
    ],
  },
  {
    id: 'aissatou', titre: null, prenom: 'Aïssatou', nom: 'Koné', metier: 'Avocate d’affaires', metierSlug: 'avocat', ville: 'Abidjan', villeSlug: 'abidjan', pays: 'CI', photo: 'avocate-portrait',
    accroche: 'Création d’entreprise, contrats commerciaux et accompagnement des PME en zone OHADA.',
    services: [
      { cle: 'statuts', titre: 'Statuts et création de société', image: 'avocate-dossiers', prix: 150_000, duree: 90, description: 'Choix de la forme, rédaction et dépôt.' },
      { cle: 'contrat', titre: 'Relecture d’un contrat commercial', image: 'avocate-tribune', prix: 75_000, description: 'Points de risque et modifications proposées sous 72 heures.' },
      { cle: 'litige', titre: 'Représentation dans un litige', image: 'avocats-equipe', prix: null, description: 'Étude du dossier, puis convention d’honoraires.' },
    ],
    realisations: [
      { cle: 'tribune', titre: 'Conférence : créer sa société en zone OHADA', image: 'avocate-tribune' },
      { cle: 'dossiers', titre: 'Accompagnement juridique d’une levée de fonds', image: 'avocate-dossiers' },
      { cle: 'guide', titre: 'Guide pratique des baux commerciaux', image: 'droit-livres' },
    ],
  },
  {
    id: 'espoir', titre: null, prenom: 'Espoir', nom: 'Mabiala', metier: 'Vidéaste', metierSlug: 'photographe', ville: 'Pointe-Noire', villeSlug: 'pointe-noire', pays: 'CG', photo: 'video-portrait',
    accroche: 'Films d’entreprise, clips et captations. Tournage léger, montage livré en dix jours.',
    services: [
      { cle: 'film', titre: 'Film de présentation d’entreprise', image: 'video-rig', prix: 450_000, duree: 480, description: 'Deux minutes, script, tournage et montage compris.' },
      { cle: 'captation', titre: 'Captation d’une conférence', image: 'video-camera', prix: 180_000, duree: 300, description: 'Une ou deux caméras, son repris à la console.' },
      { cle: 'interview', titre: 'Interview filmée', image: 'video-interview', prix: 90_000, duree: 120, description: 'Lumière, micro-cravate et trois extraits pour les réseaux.' },
    ],
    realisations: [
      { cle: 'forum', titre: 'Captation d’un forum de la jeunesse', image: 'video-salle' },
      { cle: 'serie', titre: 'Série d’entretiens avec des artisans', image: 'video-interview' },
      { cle: 'plateau', titre: 'Émission mensuelle d’une radio locale', image: 'video-camera' },
    ],
  },
  {
    id: 'moussa', titre: null, prenom: 'Moussa', nom: 'Ndiaye', metier: 'Tailleur', metierSlug: 'couturier', ville: 'Dakar', villeSlug: 'dakar', pays: 'SN', photo: 'couture-portrait',
    accroche: 'Tenues de cérémonie et prêt-à-porter en wax et bazin, sur mesure.',
    services: [
      { cle: 'tenue', titre: 'Tenue de cérémonie sur mesure', image: 'couture-atelier', prix: 35_000, description: 'Deux essayages, tissu fourni ou apporté.' },
      { cle: 'boubou', titre: 'Grand boubou brodé', image: 'couture-boubou', prix: 60_000, description: 'Bazin riche, broderie au choix sur catalogue.' },
      { cle: 'retouche', titre: 'Retouches et ajustements', image: 'couture-machine', prix: 3_000, duree: 20, description: 'Ourlet, cintrage ou fermeture, en 48 heures.' },
    ],
    realisations: [
      { cle: 'atelier', titre: 'Finitions d’une commande de cérémonie à l’atelier', image: 'couture-atelier' },
      { cle: 'pagne', titre: 'Pagnes de cérémonie pour une famille', image: 'couture-pagne' },
      { cle: 'machine', titre: 'Chemises en wax pour l’équipe d’un restaurant', image: 'couture-machine' },
      { cle: 'collection', titre: 'L’atelier pendant la collection de fin d’année', image: 'couture-groupe' },
    ],
  },
  {
    id: 'gerard', titre: null, prenom: 'Gérard', nom: 'Hounkpatin', metier: 'Chirurgien-dentiste', metierSlug: 'dentiste', ville: 'Cotonou', villeSlug: 'cotonou', pays: 'BJ', photo: 'dentiste-portrait',
    accroche: 'Soins dentaires pour toute la famille à Haie Vive, sans attente et avec un devis avant chaque traitement.',
    services: [
      { cle: 'consultation', titre: 'Consultation et bilan dentaire', image: 'dentiste-patient', prix: 10_000, duree: 30, description: 'Examen complet et plan de soins expliqué.' },
      { cle: 'detartrage', titre: 'Détartrage et polissage', image: 'dentiste-fauteuil', prix: 25_000, duree: 45, description: 'Nettoyage aux ultrasons, conseils d’hygiène.' },
      { cle: 'carie', titre: 'Soin d’une carie', image: 'dentiste-soin', prix: 30_000, duree: 60, description: 'Anesthésie locale et composite de la teinte de la dent.' },
    ],
    realisations: [
      { cle: 'ecole', titre: 'Journée de dépistage dans une école', image: 'dentiste-soin' },
      { cle: 'cabinet', titre: 'Un cabinet entièrement rééquipé', image: 'dentiste-fauteuil' },
      { cle: 'sterilisation', titre: 'Protocole de stérilisation du matériel', image: 'dentiste-outils' },
    ],
  },
  {
    id: 'brice', titre: null, prenom: 'Brice', nom: 'Nkodo', metier: 'Développeur web', metierSlug: 'developpeur-web', ville: 'Yaoundé', villeSlug: 'yaounde', pays: 'CM', photo: 'dev-salon',
    accroche: 'Sites et applications pour commerces et associations, paiement mobile intégré.',
    services: [
      { cle: 'site', titre: 'Site vitrine pour un commerce', image: 'dev-orange', prix: 350_000, duree: 90, description: 'Cinq pages, paiement mobile, mise en ligne comprise.' },
      { cle: 'appli', titre: 'Application mobile sur mesure', image: 'appli-telephone', prix: null, description: 'Maquettes, développement et publication sur les magasins.' },
      { cle: 'maintenance', titre: 'Maintenance mensuelle', image: 'dev-poste', prix: 40_000, duree: 120, description: 'Mises à jour, sauvegardes et petites corrections.' },
    ],
    realisations: [
      { cle: 'appli', titre: 'Application de prise de rendez-vous pour un cabinet', image: 'dev-poste' },
      { cle: 'site', titre: 'Boutique en ligne d’une marque de cosmétiques', image: 'boutique-en-ligne' },
      { cle: 'caisse', titre: 'Logiciel de caisse d’une librairie', image: 'code-ecran' },
    ],
  },
  {
    id: 'sarah', titre: null, prenom: 'Sarah', nom: 'Benhaddou', metier: 'Diététicienne nutritionniste', metierSlug: 'nutritionniste', ville: 'Paris', villeSlug: 'paris', pays: 'FR', photo: 'nutrition-portrait',
    accroche: 'Rééquilibrage alimentaire sans interdits, au cabinet dans le 11e ou en visio.',
    services: [
      { cle: 'bilan', titre: 'Premier bilan nutritionnel', image: 'nutrition-cereales', prix: 65, duree: 60, description: 'Habitudes, objectifs et premières pistes concrètes.' },
      { cle: 'suivi', titre: 'Consultation de suivi', image: 'nutrition-salade', prix: 45, duree: 30, description: 'On ajuste ensemble, sans jugement.' },
      { cle: 'marche', titre: 'Atelier « faire son marché »', image: 'nutrition-marche', prix: 30, duree: 90, description: 'En petit groupe, choisir et cuisiner de saison.' },
      { cle: 'appel', titre: 'Appel découverte', image: 'nutrition-oeuf', prix: 0, duree: 15, description: 'Pour vérifier que mon approche vous convient.' },
    ],
    realisations: [
      { cle: 'petit-dejeuner', titre: 'Carnet de vingt petits-déjeuners', image: 'nutrition-bols' },
      { cle: 'entreprise', titre: 'Semaine de la nutrition dans une entreprise', image: 'nutrition-salade' },
      { cle: 'recettes', titre: 'Recettes rapides pour les étudiants', image: 'nutrition-oeuf' },
    ],
  },
  {
    id: 'mireille', titre: 'dr', prenom: 'Mireille', nom: 'Kabeya', metier: 'Médecin généraliste', metierSlug: 'medecin-generaliste', ville: 'Brazzaville', villeSlug: 'brazzaville', pays: 'CG', photo: 'medecin-blouse',
    accroche: 'Consultations au cabinet et à domicile, suivi des maladies chroniques.',
    services: [
      { cle: 'consult', titre: 'Consultation de médecine générale', image: 'sante-perfusion', prix: 30_000, duree: 30, description: 'Au cabinet ou à domicile, sur réservation.' },
      { cle: 'bilan', titre: 'Bilan de santé annuel', image: 'sante-microscope', prix: 55_000, duree: 45, description: 'Examen complet, ordonnance d’analyses et lecture des résultats.' },
      { cle: 'domicile', titre: 'Visite à domicile', image: 'sante-tension', prix: 45_000, duree: 45, description: 'Bacongo, Poto-Poto et Moungali, en journée et en soirée.' },
    ],
    realisations: [
      { cle: 'depistage', titre: 'Campagne de dépistage du diabète', image: 'sante-depistage' },
      { cle: 'ecole', titre: 'Visites médicales scolaires', image: 'sante-ecole' },
      { cle: 'prelevements', titre: 'Matinée de prélèvements gratuits', image: 'sante-tension' },
    ],
  },
  {
    id: 'raissa', titre: null, prenom: 'Raïssa', nom: 'Moussavou', metier: 'Community manager', metierSlug: 'community-manager', ville: 'Libreville', villeSlug: 'libreville', pays: 'GA', photo: 'reseaux-portrait',
    accroche: 'Je fais vivre vos pages : photos, textes et réponses à vos clients, pour les restaurants et les boutiques.',
    services: [
      { cle: 'gestion', titre: 'Gestion de vos réseaux, un mois', image: 'reseaux-telephone', prix: 150_000, duree: 60, description: 'Douze publications, réponses aux messages, bilan chiffré.' },
      { cle: 'photos', titre: 'Séance photo de vos produits', image: 'reseaux-plat', prix: 60_000, duree: 120, description: 'Trente photos prêtes à publier.' },
      { cle: 'audit', titre: 'Audit de votre page', image: 'reseaux-assiettes', prix: 25_000, duree: 45, description: 'Ce qui marche, ce qui freine, dix actions simples.' },
    ],
    realisations: [
      { cle: 'restaurant', titre: 'Lancement de la page d’un restaurant du bord de mer', image: 'reseaux-assiettes' },
      { cle: 'bar', titre: 'Campagne « happy hour » d’un bar', image: 'reseaux-cocktails' },
      { cle: 'traiteur', titre: 'Catalogue en images d’un traiteur', image: 'reseaux-plat' },
    ],
  },
  {
    id: 'kwame', titre: null, prenom: 'Kwame', nom: 'Asante', metier: 'Cuisinier traiteur', metierSlug: null, ville: 'Porto-Novo', villeSlug: 'porto-novo', pays: 'BJ', photo: 'cuisine-flamme',
    accroche: 'Buffets de mariage, repas d’entreprise et cuisine ouest-africaine revisitée.',
    services: [
      { cle: 'traiteur', titre: 'Buffet traiteur pour événements', image: 'buffet-service', prix: 8_000, duree: 240, description: 'Prix par personne, service et vaisselle compris.' },
      { cle: 'chef', titre: 'Chef à domicile', image: 'assiettes-chef', prix: 75_000, duree: 240, description: 'Menu en trois temps pour deux à dix convives.' },
      { cle: 'plateaux', titre: 'Plateaux-repas pour bureaux', image: 'cuisine-marmites', prix: 4_500, duree: 30, description: 'Prix par plateau, livraison à Porto-Novo et Cotonou.' },
    ],
    realisations: [
      { cle: 'buffet', titre: 'Buffet de mariage, 200 couverts', image: 'cuisine-marmites' },
      { cle: 'plat', titre: 'Kenkey et poisson frit, menu d’un séminaire', image: 'cuisine-kenkey' },
      { cle: 'diner', titre: 'Dîner de gala d’une chambre de commerce', image: 'table-restaurant' },
    ],
  },
  {
    id: 'ndeye', titre: null, prenom: 'Ndèye', nom: 'Sarr', metier: 'Architecte', metierSlug: 'architecte', ville: 'Dakar', villeSlug: 'dakar', pays: 'SN', photo: 'architecte-portrait',
    accroche: 'Maisons et petits équipements bien ventilés, en matériaux locaux, du premier croquis à la remise des clés.',
    services: [
      { cle: 'esquisse', titre: 'Esquisse et faisabilité', image: 'architecte-piece', prix: 200_000, duree: 120, description: 'Visite du terrain, deux esquisses et un budget.' },
      { cle: 'permis', titre: 'Dossier de permis de construire', image: 'architecte-facade', prix: 650_000, duree: 120, description: 'Plans, notices et dépôt du dossier.' },
      { cle: 'chantier', titre: 'Direction de chantier', image: 'architecte-plan', prix: null, description: 'Visite hebdomadaire, comptes rendus et réception.' },
    ],
    realisations: [
      { cle: 'maison', titre: 'Maison familiale à deux niveaux, Ouakam', image: 'architecte-maison' },
      { cle: 'auvent', titre: 'Auvent en bois d’un centre culturel', image: 'architecte-bois' },
      { cle: 'bureaux', titre: 'Façade de bureaux protégée du soleil', image: 'architecte-facade' },
    ],
  },
  {
    id: 'thomas', titre: null, prenom: 'Thomas', nom: 'Lenoir', metier: 'Avocat en droit du travail', metierSlug: 'avocat', ville: 'Paris', villeSlug: 'paris', pays: 'FR', photo: 'avocat-portrait',
    accroche: 'Licenciement, rupture conventionnelle, contrat : des réponses claires, pour les salariés comme pour les petites entreprises.',
    services: [
      { cle: 'rendez-vous', titre: 'Premier rendez-vous', image: 'avocat-negociation', prix: 120, duree: 45, description: 'On lit vos documents et on chiffre vos options.' },
      { cle: 'negociation', titre: 'Négociation d’une rupture conventionnelle', image: 'avocat-notes', prix: 900, duree: 60, description: 'Forfait : stratégie, échanges avec l’employeur, relecture.' },
      { cle: 'prudhommes', titre: 'Dossier aux prud’hommes', image: 'avocat-bibliotheque', prix: null, description: 'Convention d’honoraires remise avant tout engagement.' },
    ],
    realisations: [
      { cle: 'permanence', titre: 'Permanence gratuite dans une maison de quartier', image: 'avocat-negociation' },
      { cle: 'accord', titre: 'Accord sur le télétravail d’une PME', image: 'avocat-associes' },
      { cle: 'veille', titre: 'Lettre mensuelle sur le droit du travail', image: 'avocat-bibliotheque' },
    ],
  },
  {
    id: 'ibrahim', titre: null, prenom: 'Ibrahim', nom: 'Sawadogo', metier: 'Chef de chantier', metierSlug: 'macon', ville: 'Bouaké', villeSlug: 'bouake', pays: 'CI', photo: 'btp-casque',
    accroche: 'Gros œuvre et suivi de chantier, maisons individuelles et petits immeubles.',
    services: [
      { cle: 'chantier', titre: 'Suivi de chantier, maison individuelle', image: 'btp-equipe', prix: null, description: 'Visites hebdomadaires et compte rendu photo.' },
      { cle: 'maconnerie', titre: 'Maçonnerie et enduits', image: 'macon-fenetre', prix: 6_500, duree: 480, description: 'Prix au mètre carré, main-d’œuvre seule.' },
      { cle: 'ferraillage', titre: 'Ferraillage de fondations', image: 'ferraillage', prix: 180_000, duree: 480, description: 'Pour une maison de plain-pied, plan de l’ingénieur respecté.' },
    ],
    realisations: [
      { cle: 'villa', titre: 'Maison R+1 livrée en onze mois', image: 'btp-maison' },
      { cle: 'fondations', titre: 'Fondations d’un immeuble de trois niveaux', image: 'btp-fouille' },
      { cle: 'immeuble', titre: 'Immeuble de logements en fin de gros œuvre', image: 'immeuble-chantier' },
      { cle: 'equipe', titre: 'Ferraillage avant le coulage d’une dalle', image: 'btp-equipe' },
    ],
  },
  {
    id: 'estelle', titre: null, prenom: 'Estelle', nom: 'Manga', metier: 'Coach de vie', metierSlug: 'coach-de-vie', ville: 'Yaoundé', villeSlug: 'yaounde', pays: 'CM', photo: 'vie-portrait',
    accroche: 'Retrouver de l’élan après une période difficile : écoute, mouvement et petits pas concrets.',
    services: [
      { cle: 'seance', titre: 'Séance individuelle', image: 'vie-montagne', prix: 15_000, duree: 60, description: 'En face à face ou au téléphone.' },
      { cle: 'marche', titre: 'Marche accompagnée au mont Fébé', image: 'vie-marche', prix: 10_000, duree: 90, description: 'Parler en marchant, le samedi matin.' },
      { cle: 'yoga', titre: 'Initiation au yoga', image: 'vie-yoga', prix: 7_500, duree: 75, description: 'Groupe de huit personnes, tapis prêtés.' },
    ],
    realisations: [
      { cle: 'reveil', titre: 'Réveil musculaire du dimanche, ouvert à tous', image: 'vie-groupe' },
      { cle: 'nocturne', titre: 'Marche nocturne entre femmes', image: 'vie-course' },
      { cle: 'retraite', titre: 'Week-end de yoga à Kribi', image: 'vie-yoga' },
    ],
  },
  {
    id: 'nadege', titre: null, prenom: 'Nadège', nom: 'Ondo', metier: 'Coiffeuse', metierSlug: 'coiffeur', ville: 'Libreville', villeSlug: 'libreville', pays: 'GA', photo: 'coiffure-portrait',
    accroche: 'Tresses, nattes et soins des cheveux naturels, au salon ou à domicile.',
    services: [
      { cle: 'tresses', titre: 'Tresses et soins naturels', image: 'coiffure-tresses', prix: 12_000, duree: 180, description: 'Au salon ou à domicile, mèches fournies sur demande.' },
      { cle: 'vanilles', titre: 'Vanilles et soin hydratant', image: 'coiffure-vanilles', prix: 15_000, duree: 150, description: 'Lavage, soin au karité et mise en forme.' },
      { cle: 'mariee', titre: 'Coiffure de mariée', image: 'coiffure-mariee', prix: 50_000, duree: 120, description: 'Essai compris, pose des ornements le jour même.' },
    ],
    realisations: [
      { cle: 'chignon', titre: 'Chignon tressé pour une cérémonie', image: 'coiffure-chignon' },
      { cle: 'cauris', titre: 'Nattes collées, finitions en cauris', image: 'coiffure-nattes' },
      { cle: 'tresses', titre: 'Tresses fines, pose en salon', image: 'coiffure-tresses' },
    ],
  },
  {
    id: 'julien', titre: null, prenom: 'Julien', nom: 'Morel', metier: 'Artisan maroquinier', metierSlug: null, ville: 'Lyon', villeSlug: 'lyon', pays: 'FR', photo: 'cuir-portrait',
    accroche: 'Sacs, portefeuilles et ceintures cousus main en cuir tanné végétal. Atelier ouvert à la Croix-Rousse.',
    services: [
      { cle: 'portefeuille', titre: 'Portefeuille sur mesure', image: 'cuir-pochette', prix: 85, duree: 30, description: 'Choix du cuir, du fil et des initiales.' },
      { cle: 'stage', titre: 'Stage d’initiation', image: 'cuir-compas', prix: 110, duree: 240, description: 'Une matinée, vous repartez avec votre pochette.' },
      { cle: 'reparation', titre: 'Réparation de sac', image: 'cuir-etabli', prix: null, description: 'Envoyez trois photos, réponse sous deux jours.' },
    ],
    realisations: [
      { cle: 'outils', titre: 'Trousse à outils d’un ébéniste', image: 'cuir-outils' },
      { cle: 'pochette', titre: 'Série de pochettes pour une librairie', image: 'cuir-pochette' },
      { cle: 'marche', titre: 'Étal du marché des créateurs', image: 'cuir-etabli' },
    ],
  },
  {
    id: 'fanta', titre: null, prenom: 'Fanta', nom: 'Bamba', metier: 'Wedding planner', metierSlug: 'wedding-planner', ville: 'Abidjan', villeSlug: 'abidjan', pays: 'CI', photo: 'noces-portrait',
    accroche: 'Dot, mairie, réception : une seule personne coordonne tout, vous profitez de la journée.',
    services: [
      { cle: 'complet', titre: 'Organisation complète', image: 'noces-salle', prix: 900_000, duree: 120, description: 'Budget, prestataires, planning et présence le jour J.' },
      { cle: 'jour-j', titre: 'Coordination du jour J', image: 'noces-allee', prix: 300_000, duree: 720, description: 'Reprise de votre organisation un mois avant.' },
      { cle: 'deco', titre: 'Décoration de la réception', image: 'noces-tente', prix: null, description: 'Tentes, tables, fleurs et lumières, selon le nombre d’invités.' },
      { cle: 'rencontre', titre: 'Première rencontre', image: 'noces-bouquet', prix: 0, duree: 45, description: 'Vos envies, votre budget, notre calendrier.' },
    ],
    realisations: [
      { cle: 'danse', titre: 'Ouverture du bal, 350 invités', image: 'noces-danse' },
      { cle: 'table', titre: 'Table d’honneur aux dahlias', image: 'noces-fleurs' },
      { cle: 'jardin', titre: 'Cérémonie en plein air à Bassam', image: 'noces-allee' },
    ],
  },
  {
    id: 'kevin', titre: null, prenom: 'Kévin', nom: 'Adjovi', metier: 'Menuisier ébéniste', metierSlug: 'menuisier', ville: 'Cotonou', villeSlug: 'cotonou', pays: 'BJ', photo: 'menuisier-portrait',
    accroche: 'Meubles sur mesure en bois local : iroko, acajou, teck.',
    services: [
      { cle: 'meuble', titre: 'Meuble sur mesure en bois local', image: 'menuisier-planches', prix: null, description: 'Prise de mesures sur place, plan validé avant fabrication.' },
      { cle: 'table', titre: 'Table de repas, six places', image: 'menuiserie-banc', prix: 185_000, duree: 60, description: 'Iroko huilé, livraison à Cotonou comprise.' },
      { cle: 'fauteuil', titre: 'Restauration de fauteuils', image: 'menuiserie-fauteuil', prix: 35_000, duree: 60, description: 'Structure, assise et garniture, prix par fauteuil.' },
    ],
    realisations: [
      { cle: 'commode', titre: 'Commode en iroko, finition huilée', image: 'menuisier-meuble' },
      { cle: 'planches', titre: 'Bibliothèque murale sur mesure', image: 'menuisier-planches' },
      { cle: 'sculpture', titre: 'Panneaux sculptés d’une salle de réception', image: 'menuiserie-ciseau' },
    ],
  },
  {
    id: 'cheikh', titre: null, prenom: 'Cheikh', nom: 'Gueye', metier: 'Expert-comptable', metierSlug: 'expert-comptable', ville: 'Dakar', villeSlug: 'dakar', pays: 'SN', photo: 'gestion-portrait',
    accroche: 'Comptabilité et déclarations des commerces et des GIE, expliquées sans jargon.',
    services: [
      { cle: 'tenue', titre: 'Tenue comptable mensuelle', image: 'gestion-poste', prix: 75_000, duree: 60, description: 'Saisie, rapprochement bancaire et tableau de bord.' },
      { cle: 'declaration', titre: 'Déclaration fiscale annuelle', image: 'gestion-clavier', prix: 120_000, duree: 90, description: 'Préparation, dépôt et réponse à l’administration.' },
      { cle: 'conseil', titre: 'Heure de conseil', image: 'gestion-stylo', prix: 20_000, duree: 60, description: 'Un sujet, une réponse écrite dans la semaine.' },
    ],
    realisations: [
      { cle: 'gie', titre: 'Remise à niveau des comptes d’un GIE de pêcheurs', image: 'gestion-poste' },
      { cle: 'rapport', titre: 'Rapport financier d’une ONG', image: 'gestion-rapport' },
      { cle: 'formation', titre: 'Cahier de caisse simplifié pour les commerçants', image: 'gestion-stylo' },
    ],
  },
  {
    id: 'grace', titre: null, prenom: 'Grâce', nom: 'Malonga', metier: 'Couturière', metierSlug: 'couturier', ville: 'Dolisie', villeSlug: 'dolisie', pays: 'CG', photo: 'couturiere-portrait',
    accroche: 'Robes, uniformes et linge de maison. Travail soigné, délais tenus.',
    services: [
      { cle: 'robe', titre: 'Robe en pagne', image: 'couturiere-surjet', prix: 18_000, duree: 45, description: 'Un essayage, livraison en une semaine.' },
      { cle: 'uniformes', titre: 'Uniformes scolaires', image: 'couturiere-equipe', prix: 9_000, duree: 20, description: 'Prix par tenue, tarif dégressif dès dix pièces.' },
      { cle: 'cours', titre: 'Cours de couture débutant', image: 'couturiere-atelier', prix: 5_000, duree: 120, description: 'Le mercredi, machine et tissu fournis.' },
    ],
    realisations: [
      { cle: 'ecole', titre: 'Deux cents uniformes pour une école', image: 'couturiere-equipe' },
      { cle: 'boutique', titre: 'L’atelier-boutique du centre-ville', image: 'couturiere-boutique' },
      { cle: 'eleves', titre: 'Premières robes des élèves de l’atelier', image: 'couturiere-atelier' },
    ],
  },
  {
    id: 'fatou', titre: null, prenom: 'Fatou', nom: 'Diallo', metier: 'Graphiste', metierSlug: 'graphiste', ville: 'Dakar', villeSlug: 'dakar', pays: 'SN', photo: 'portrait-femme',
    accroche: 'Logos, chartes graphiques et supports imprimés pour les marques qui se lancent.',
    services: [
      { cle: 'logo', titre: 'Logo et charte graphique', image: 'design-ecran', prix: 120_000, duree: 90, description: 'Trois pistes, deux allers-retours, fichiers pour l’impression et le web.' },
      { cle: 'flyer', titre: 'Affiche ou dépliant', image: 'design-tablette', prix: 35_000, duree: 45, description: 'Mise en page prête à imprimer en trois jours.' },
      { cle: 'couleurs', titre: 'Palette et guide de couleurs', image: 'nuancier', prix: 45_000, duree: 60, description: 'Des teintes fidèles à l’écran comme sur papier.' },
    ],
    realisations: [
      { cle: 'identite', titre: 'Identité visuelle d’une boutique de thé', image: 'design-tablette' },
      { cle: 'impression', titre: 'Programme imprimé d’un festival de musique', image: 'impression' },
      { cle: 'ecran', titre: 'Site et supports d’une galerie d’art', image: 'design-ecran' },
    ],
  },
  {
    id: 'camille', titre: null, prenom: 'Camille', nom: 'Roussel', metier: 'Traductrice anglais-français', metierSlug: 'traducteur', ville: 'Paris', villeSlug: 'paris', pays: 'FR', photo: 'traduction-portrait',
    accroche: 'Contrats, sites et livres : des traductions qui se lisent comme un texte d’origine.',
    services: [
      { cle: 'document', titre: 'Traduction d’un document', image: 'traduction-plume', prix: 95, duree: 60, description: 'Jusqu’à 1 000 mots, livrés sous 48 heures.' },
      { cle: 'relecture', titre: 'Relecture et correction', image: 'traduction-livres', prix: 40, duree: 60, description: 'Une heure de travail sur votre texte en français.' },
      { cle: 'livre', titre: 'Traduction d’un livre', image: 'traduction-rayons', prix: null, description: 'Un chapitre d’essai avant de s’engager.' },
    ],
    realisations: [
      { cle: 'roman', titre: 'Roman policier traduit pour un éditeur', image: 'traduction-etagere' },
      { cle: 'catalogue', titre: 'Catalogue d’une exposition de textiles', image: 'traduction-livres' },
      { cle: 'site', titre: 'Correspondance d’un écrivain voyageur', image: 'traduction-plume' },
    ],
  },
  {
    id: 'olivier', titre: null, prenom: 'Olivier', nom: 'Mbarga', metier: 'Architecte d’intérieur', metierSlug: 'architecte', ville: 'Douala', villeSlug: 'douala', pays: 'CM', photo: 'portrait-homme',
    accroche: 'Aménagement de logements et de bureaux, du plan au choix du mobilier.',
    services: [
      { cle: 'amenag', titre: 'Aménagement d’un séjour', image: 'interieur-deco', prix: 500_000, duree: 120, description: 'Plan, choix des matériaux et du mobilier, suivi des artisans.' },
      { cle: 'cuisine', titre: 'Conception d’une cuisine', image: 'cuisine-noire', prix: 280_000, duree: 120, description: 'Plan coté, implantation et liste d’achats.' },
      { cle: 'conseil', titre: 'Visite conseil', image: 'interieur-salon', prix: 40_000, duree: 90, description: 'Deux heures chez vous, croquis et adresses utiles.' },
    ],
    realisations: [
      { cle: 'salon', titre: 'Séjour ouvert, appartement à Bonamoussadi', image: 'interieur-salon' },
      { cle: 'accueil', titre: 'Salon d’attente d’un cabinet de conseil', image: 'salon-jaune' },
      { cle: 'sejour', titre: 'Petit séjour clair, canapé bleu', image: 'sejour-bleu' },
      { cle: 'deco', titre: 'Salon et coin lecture, mobilier local', image: 'interieur-deco' },
    ],
  },
  {
    id: 'awa', titre: null, prenom: 'Awa', nom: 'Fall', metier: 'Sage-femme', metierSlug: 'sage-femme', ville: 'Saint-Louis', villeSlug: 'saint-louis', pays: 'SN', photo: 'sagefemme-portrait',
    accroche: 'Suivi de grossesse, préparation à la naissance et visites après l’accouchement, en français et en wolof.',
    services: [
      { cle: 'suivi', titre: 'Consultation de suivi de grossesse', image: 'sagefemme-salle', prix: 8_000, duree: 30, description: 'Examen, écoute et réponses à vos questions.' },
      { cle: 'preparation', titre: 'Préparation à la naissance', image: 'sagefemme-dossiers', prix: 25_000, duree: 90, description: 'Trois séances en petit groupe, le conjoint est bienvenu.' },
      { cle: 'visite', titre: 'Visite après la naissance', image: 'sagefemme-equipe', prix: 12_000, duree: 45, description: 'À domicile dans les dix jours : bébé, allaitement, repos.' },
    ],
    realisations: [
      { cle: 'carnet', titre: 'Carnet de suivi remis à chaque maman', image: 'sagefemme-dossiers' },
      { cle: 'hygiene', titre: 'Atelier d’hygiène à la maternité', image: 'sagefemme-cour' },
      { cle: 'garde', titre: 'Une équipe de garde renforcée le week-end', image: 'sagefemme-salle' },
    ],
  },
  {
    id: 'christelle', titre: 'dr', prenom: 'Christelle', nom: 'Abena', metier: 'Pédiatre', metierSlug: 'pediatre', ville: 'Yaoundé', villeSlug: 'yaounde', pays: 'CM', photo: 'medecin-portrait',
    accroche: 'Suivi des enfants de la naissance à l’adolescence, vaccinations.',
    services: [
      { cle: 'pediatre', titre: 'Consultation pédiatrique', image: 'enfant-consultation', prix: 15_000, duree: 30, description: 'Suivi de croissance et vaccinations.' },
      { cle: 'nouveau-ne', titre: 'Première visite du nouveau-né', image: 'bebe-pere', prix: 20_000, duree: 45, description: 'Examen complet et conseils aux jeunes parents.' },
      { cle: 'vaccin', titre: 'Rendez-vous de vaccination', image: 'bebe-rire', prix: 5_000, duree: 15, description: 'Vaccin non compris, carnet mis à jour.' },
    ],
    realisations: [
      { cle: 'classe', titre: 'Leçon d’hygiène dans une maternelle', image: 'classe-hygiene' },
      { cle: 'ecole', titre: 'Dépistage visuel de toute une école', image: 'ecole-groupe' },
      { cle: 'parents', titre: 'Rencontres du samedi avec les parents', image: 'bebe-rire' },
    ],
  },
  {
    id: 'lucas', titre: null, prenom: 'Lucas', nom: 'Ferreira', metier: 'Développeur d’applications', metierSlug: 'developpeur-web', ville: 'Lyon', villeSlug: 'lyon', pays: 'FR', photo: 'mobile-portrait',
    accroche: 'Applications web et mobiles pour les associations et les commerces, livrées par petites étapes.',
    services: [
      { cle: 'prototype', titre: 'Prototype en cinq jours', image: 'mobile-croquis', prix: 1_900, duree: 480, description: 'Une version cliquable à montrer à vos clients.' },
      { cle: 'developpement', titre: 'Développement d’une application', image: 'mobile-imac', prix: null, description: 'Découpage en lots, démonstration toutes les deux semaines.' },
      { cle: 'depannage', titre: 'Dépannage d’un site', image: 'mobile-terminal', prix: 80, duree: 60, description: 'Prix à l’heure, diagnostic offert.' },
    ],
    realisations: [
      { cle: 'benevoles', titre: 'Planning de bénévoles pour une banque alimentaire', image: 'mobile-frappe' },
      { cle: 'tableau', titre: 'Tableau de bord d’une coopérative vélo', image: 'mobile-nuit' },
      { cle: 'theatre', titre: 'Billetterie d’un petit théâtre', image: 'mobile-imac' },
    ],
  },
  {
    id: 'linda', titre: null, prenom: 'Linda', nom: 'Asamoah', metier: 'Kinésithérapeute', metierSlug: 'kinesitherapeute', ville: 'Abidjan', villeSlug: 'abidjan', pays: 'CI', photo: 'medecin-cabinet',
    accroche: 'Rééducation après blessure, kinésithérapie du sport et du dos.',
    services: [
      { cle: 'kine', titre: 'Séance de rééducation', image: 'etirement-duo', prix: 20_000, duree: 45, description: 'Bilan à la première séance, programme d’exercices.' },
      { cle: 'dos', titre: 'École du dos', image: 'etirement-sol', prix: 12_000, duree: 60, description: 'Séance à deux ou trois, gestes à refaire chez soi.' },
      { cle: 'sport', titre: 'Reprise du sport après blessure', image: 'salle-velos', prix: 25_000, duree: 60, description: 'Tests, renforcement et feu vert progressif.' },
    ],
    realisations: [
      { cle: 'coureuses', titre: 'Suivi d’un club de coureuses', image: 'etirement-seule' },
      { cle: 'entreprise', titre: 'Ateliers « bien assis » en entreprise', image: 'etirement-sol' },
      { cle: 'salle', titre: 'Programme de reprise en salle', image: 'salle-velos' },
    ],
  },
  {
    id: 'serge', titre: null, prenom: 'Serge', nom: 'Obame', metier: 'Notaire', metierSlug: 'notaire', ville: 'Libreville', villeSlug: 'libreville', pays: 'GA', photo: 'notaire-portrait',
    accroche: 'Achats de terrain, successions et contrats de mariage, avec des frais annoncés dès le premier rendez-vous.',
    services: [
      { cle: 'conseil', titre: 'Rendez-vous de conseil', image: 'notaire-rendezvous', prix: 30_000, duree: 45, description: 'Lecture de vos pièces et marche à suivre.' },
      { cle: 'vente', titre: 'Acte de vente immobilière', image: 'notaire-signature', prix: null, description: 'Vérification du titre, rédaction et enregistrement.' },
      { cle: 'contrat', titre: 'Contrat de mariage', image: 'notaire-plume', prix: 150_000, duree: 60, description: 'Explication des régimes, puis rédaction de l’acte.' },
    ],
    realisations: [
      { cle: 'archives', titre: 'Archives de l’étude classées et numérisées', image: 'notaire-couloir' },
      { cle: 'guide', titre: 'Mode d’emploi d’une succession', image: 'notaire-livre' },
      { cle: 'lotissement', titre: 'Vente des parcelles d’un lotissement', image: 'notaire-signature' },
    ],
  },
  {
    id: 'mariam', titre: null, prenom: 'Mariam', nom: 'Traoré', metier: 'Artisane, bijoux en perles', metierSlug: null, ville: 'Thiès', villeSlug: 'thies', pays: 'SN', photo: 'artisane-etal',
    accroche: 'Parures en perles de verre et de bois, commandes pour cérémonies.',
    services: [
      { cle: 'bijoux', titre: 'Parure en perles sur commande', image: 'collier-perles', prix: 15_000, duree: 30, description: 'Collier, bracelet et boucles assortis à la tenue.' },
      { cle: 'bracelet', titre: 'Bracelet tressé personnalisé', image: 'bracelets-perles', prix: 4_000, duree: 15, description: 'Couleurs et prénom au choix.' },
      { cle: 'atelier', titre: 'Atelier perles entre amies', image: 'colliers-bois', prix: 7_000, duree: 120, description: 'Prix par personne, chacune repart avec son collier.' },
    ],
    realisations: [
      { cle: 'perles', titre: 'Parures en perles pour une cérémonie', image: 'bijoux-table' },
      { cle: 'poignets', titre: 'Bracelets d’une troupe de danse', image: 'bracelets-poignet' },
      { cle: 'collier', titre: 'Collier de mariée, perles rosées', image: 'collier-perles' },
    ],
  },
  {
    id: 'rodrigue', titre: null, prenom: 'Rodrigue', nom: 'Tchoumi', metier: 'Électricien', metierSlug: 'electricien', ville: 'Bafoussam', villeSlug: 'bafoussam', pays: 'CM', photo: 'elec-portrait',
    accroche: 'Installations neuves, mises aux normes et dépannage, avec un schéma remis à la fin des travaux.',
    services: [
      { cle: 'depannage', titre: 'Dépannage électrique', image: 'elec-disjoncteurs', prix: 10_000, duree: 60, description: 'Déplacement et première heure, dans Bafoussam.' },
      { cle: 'installation', titre: 'Installation complète d’une maison', image: 'elec-echelle', prix: null, description: 'Plan, tableau, prises et éclairage, garantie un an.' },
      { cle: 'eclairage', titre: 'Éclairage intérieur et extérieur', image: 'elec-lampe', prix: 35_000, duree: 180, description: 'Pose de six points lumineux, matériel non compris.' },
    ],
    realisations: [
      { cle: 'normes', titre: 'Mise aux normes d’un ancien bâtiment', image: 'elec-boitier' },
      { cle: 'galerie', titre: 'Contrôle de la galerie technique d’un hôtel', image: 'elec-equipe' },
      { cle: 'terrasse', titre: 'Terrasse d’un restaurant éclairée', image: 'elec-lampe' },
    ],
  },
  {
    id: 'nadia', titre: null, prenom: 'Nadia', nom: 'Amrani', metier: 'Photographe de mariage', metierSlug: 'photographe', ville: 'Marseille', villeSlug: 'marseille', pays: 'FR', photo: 'photographe-portrait',
    accroche: 'Des images sur le vif, sans poses forcées. Provence, et partout ailleurs quand vous m’invitez.',
    services: [
      { cle: 'mariage', titre: 'Mariage, journée complète', image: 'photographe-confettis', prix: 1_650, duree: 720, description: 'Des préparatifs à la première danse, 500 photos.' },
      { cle: 'couple', titre: 'Séance de couple', image: 'photographe-lac', prix: 190, duree: 90, description: 'Au bord de l’eau, trente photos retouchées.' },
      { cle: 'studio', titre: 'Portrait en studio', image: 'photographe-plateau', prix: 140, duree: 60, description: 'Lumière et fond au choix, dix photos.' },
    ],
    realisations: [
      { cle: 'pont', titre: 'Un mariage à la campagne', image: 'photographe-pont' },
      { cle: 'beaute', titre: 'Portraits pour une maquilleuse', image: 'photographe-beaute' },
      { cle: 'argentique', titre: 'Série à l’appareil argentique', image: 'photographe-boitiers' },
      { cle: 'confettis', titre: 'Sortie de mairie sous les confettis', image: 'photographe-confettis' },
    ],
  },
  {
    id: 'elodie', titre: null, prenom: 'Élodie', nom: 'Agossou', metier: 'Développeuse web', metierSlug: 'developpeur-web', ville: 'Cotonou', villeSlug: 'cotonou', pays: 'BJ', photo: 'devweb-portrait',
    accroche: 'Des sites légers qui s’ouvrent vite, même avec une petite connexion.',
    services: [
      { cle: 'site', titre: 'Site d’une page', image: 'devweb-canape', prix: 120_000, duree: 60, description: 'Textes, photos et bouton WhatsApp, en une semaine.' },
      { cle: 'boutique', titre: 'Boutique en ligne', image: 'devweb-lignes', prix: 450_000, duree: 120, description: 'Catalogue, commandes et paiement mobile.' },
      { cle: 'vitesse', titre: 'Accélération d’un site existant', image: 'devweb-couleurs', prix: 80_000, duree: 60, description: 'Mesures avant et après, corrections comprises.' },
    ],
    realisations: [
      { cle: 'cooperative', titre: 'Catalogue d’une coopérative de karité', image: 'devweb-canape' },
      { cle: 'agenda', titre: 'Agenda culturel de Cotonou', image: 'devweb-bureau' },
      { cle: 'ecole', titre: 'Espace des parents d’une école', image: 'devweb-lignes' },
    ],
  },
  {
    id: 'jeanmarc', titre: null, prenom: 'Jean-Marc', nom: 'Fotso', metier: 'Consultant en stratégie', metierSlug: 'consultant', ville: 'Douala', villeSlug: 'douala', pays: 'CM', photo: 'portrait-jeune',
    accroche: 'Plans d’affaires, organisation et recherche de financement pour les PME.',
    services: [
      { cle: 'strat', titre: 'Atelier de stratégie d’une journée', image: 'salle-blanche', prix: 200_000, duree: 420, description: 'Diagnostic, priorités et plan d’action écrit.' },
      { cle: 'plan', titre: 'Plan d’affaires', image: 'plan-notes', prix: 350_000, duree: 120, description: 'Étude, prévisions sur trois ans et dossier pour la banque.' },
      { cle: 'mentorat', titre: 'Mentorat de dirigeant', image: 'dev-cafe', prix: 50_000, duree: 60, description: 'Un rendez-vous par mois, un sujet à la fois.' },
    ],
    realisations: [
      { cle: 'strat', titre: 'Plan d’affaires d’une coopérative agricole', image: 'dev-cafe' },
      { cle: 'equipe', titre: 'Fusion de deux équipes commerciales', image: 'equipe-poings' },
      { cle: 'financement', titre: 'Dossier de financement d’une laiterie', image: 'tableau-de-bord' },
    ],
  },
  {
    id: 'severin', titre: null, prenom: 'Séverin', nom: 'Dossou', metier: 'Formateur en informatique', metierSlug: 'formateur', ville: 'Daloa', villeSlug: 'daloa', pays: 'CI', photo: 'formateur-portrait',
    accroche: 'Bureautique, internet et outils de gestion : des formations pratiques, un ordinateur par personne.',
    services: [
      { cle: 'bureautique', titre: 'Formation bureautique, cinq jours', image: 'formateur-salle', prix: 60_000, duree: 360, description: 'Texte, tableur et messagerie, attestation remise.' },
      { cle: 'particulier', titre: 'Cours particulier', image: 'formateur-stagiaire', prix: 8_000, duree: 60, description: 'À votre rythme, au centre ou chez vous.' },
      { cle: 'entreprise', titre: 'Formation en entreprise', image: 'formateur-rangee', prix: null, description: 'Programme construit sur vos documents réels.' },
    ],
    realisations: [
      { cle: 'mairie', titre: 'Quarante agents municipaux formés au tableur', image: 'formateur-rangee' },
      { cle: 'club', titre: 'Club de programmation du samedi', image: 'formateur-atelier' },
      { cle: 'examen', titre: 'Session de certification', image: 'formateur-amphi' },
    ],
  },
  {
    id: 'prince', titre: null, prenom: 'Prince', nom: 'Loemba', metier: 'Barbier', metierSlug: 'coiffeur', ville: 'Pointe-Noire', villeSlug: 'pointe-noire', pays: 'CG', photo: 'barbier-portrait',
    accroche: 'Coupes nettes, barbes soignées et bonne musique. Avec ou sans rendez-vous, sept jours sur sept.',
    services: [
      { cle: 'coupe', titre: 'Coupe homme', image: 'barbier-coupe', prix: 3_000, duree: 30, description: 'Tondeuse ou ciseaux, contours au rasoir.' },
      { cle: 'barbe', titre: 'Taille de barbe', image: 'barbier-barbe', prix: 2_000, duree: 20, description: 'Serviette chaude et huile de finition.' },
      { cle: 'domicile', titre: 'Coupe à domicile', image: 'barbier-atelier', prix: 7_000, duree: 45, description: 'Pour vous, un marié ou un proche alité.' },
    ],
    realisations: [
      { cle: 'mariage', titre: 'Le marié et ses six témoins', image: 'barbier-coupe' },
      { cle: 'femme', titre: 'Coupe courte pour femme', image: 'barbier-cliente' },
      { cle: 'quartier', titre: 'Coupes offertes à la rentrée des classes', image: 'barbier-salon' },
    ],
  },
  {
    id: 'karl', titre: null, prenom: 'Karl', nom: 'Desrosiers', metier: 'Coach sportif et bien-être', metierSlug: 'coach-de-vie', ville: 'Marseille', villeSlug: 'marseille', pays: 'FR', photo: 'sport-portrait',
    accroche: 'Se remettre en mouvement dehors, toute l’année, quel que soit votre niveau.',
    services: [
      { cle: 'seance', titre: 'Séance individuelle en plein air', image: 'sport-traction', prix: 45, duree: 60, description: 'Matériel fourni, au parc ou sur la Corniche.' },
      { cle: 'course', titre: 'Programme « premiers 5 km »', image: 'sport-course', prix: 160, duree: 60, description: 'Huit semaines, une sortie encadrée par semaine.' },
      { cle: 'bilan', titre: 'Bilan de forme', image: 'sport-chaussures', prix: 0, duree: 30, description: 'Tests simples et objectifs, sans engagement.' },
    ],
    realisations: [
      { cle: 'groupe', titre: 'Vingt débutants à l’arrivée des 5 km', image: 'sport-course' },
      { cle: 'colline', titre: 'Sorties du dimanche dans les collines', image: 'sport-colline' },
      { cle: 'barres', titre: 'Entraînement aux barres du parc', image: 'sport-traction' },
    ],
  },
  {
    id: 'sylvie', titre: null, prenom: 'Sylvie', nom: 'Ngo Bassong', metier: 'Expert-comptable', metierSlug: 'expert-comptable', ville: 'Douala', villeSlug: 'douala', pays: 'CM', photo: 'comptable-portrait',
    accroche: 'Vos comptes à jour, vos déclarations à l’heure et des chiffres que vous comprenez.',
    services: [
      { cle: 'mensuel', titre: 'Comptabilité mensuelle d’une PME', image: 'comptable-saisie', prix: 90_000, duree: 60, description: 'Tenue, déclarations et point téléphonique.' },
      { cle: 'bilan', titre: 'Bilan annuel', image: 'comptable-calcul', prix: 300_000, duree: 120, description: 'États financiers OHADA et rendez-vous de restitution.' },
      { cle: 'creation', titre: 'Accompagnement à la création', image: 'comptable-bureau', prix: 60_000, duree: 90, description: 'Régime fiscal, premiers mois et modèles de factures.' },
    ],
    realisations: [
      { cle: 'boulangerie', titre: 'Prix de revient d’une chaîne de boulangeries', image: 'comptable-calcul' },
      { cle: 'cabinet', titre: 'Passage au zéro papier d’un cabinet médical', image: 'comptable-saisie' },
      { cle: 'archives', titre: 'Cinq ans d’archives remis en ordre', image: 'comptable-bureau' },
    ],
  },
  {
    id: 'bernadette', titre: null, prenom: 'Bernadette', nom: 'Sossa', metier: 'Agent immobilier', metierSlug: 'agent-immobilier', ville: 'Abomey-Calavi', villeSlug: 'abomey-calavi', pays: 'BJ', photo: 'immo-portrait',
    accroche: 'Locations et ventes vérifiées : je visite chaque bien et je contrôle chaque titre avant de vous le montrer.',
    services: [
      { cle: 'recherche', titre: 'Recherche de location', image: 'immo-salon', prix: 25_000, duree: 60, description: 'Trois visites sélectionnées en dix jours.' },
      { cle: 'vente', titre: 'Mise en vente de votre bien', image: 'immo-villa', prix: null, description: 'Estimation, photos et visites, honoraires à la vente.' },
      { cle: 'gestion', titre: 'Gestion locative mensuelle', image: 'immo-chambre', prix: 15_000, duree: 30, description: 'Loyers, quittances et petits travaux.' },
    ],
    realisations: [
      { cle: 'villa', titre: 'Villa avec clôture vendue à Calavi', image: 'immo-maison' },
      { cle: 'loft', titre: 'Appartement meublé loué à l’année', image: 'immo-loft' },
      { cle: 'studio', titre: 'Studio étudiant près de l’université', image: 'immo-chambre' },
    ],
  },
  {
    id: 'landry', titre: null, prenom: 'Landry', nom: 'Nzamba', metier: 'Plombier', metierSlug: 'plombier', ville: 'Franceville', villeSlug: 'franceville', pays: 'GA', photo: 'plombier-portrait',
    accroche: 'Fuites, salles d’eau et forages. Prix annoncé avant de commencer.',
    services: [
      { cle: 'fuite', titre: 'Recherche et réparation de fuite', image: 'plombier-pieces', prix: 20_000, duree: 90, description: 'Déplacement et main-d’œuvre, pièces en sus.' },
      { cle: 'tuyauterie', titre: 'Pose de tuyauterie', image: 'plombier-tuyau', prix: 75_000, duree: 480, description: 'Une journée à deux, cuisine ou salle d’eau.' },
      { cle: 'forage', titre: 'Forage et pompe', image: 'plombier-forage', prix: null, description: 'Étude du terrain, forage et raccordement.' },
    ],
    realisations: [
      { cle: 'cuisine', titre: 'Arrivées d’eau d’une cuisine ouverte', image: 'plombier-cuisine' },
      { cle: 'village', titre: 'Point d’eau pour deux cents foyers', image: 'plombier-forage' },
      { cle: 'urgence', titre: 'Camion équipé pour les urgences', image: 'plombier-outils' },
    ],
  },
  {
    id: 'mael', titre: null, prenom: 'Maël', nom: 'Joubert', metier: 'Graphiste indépendant', metierSlug: 'graphiste', ville: 'Paris', villeSlug: 'paris', pays: 'FR', photo: 'graphiste-portrait',
    accroche: 'Identités visuelles pour les cafés, les labels et les maisons d’édition.',
    services: [
      { cle: 'identite', titre: 'Identité visuelle complète', image: 'graphiste-poste', prix: 1_400, duree: 120, description: 'Logo, couleurs, typographies et mode d’emploi.' },
      { cle: 'edition', titre: 'Mise en page d’un livre', image: 'graphiste-livres', prix: 750, duree: 90, description: 'Jusqu’à 120 pages, fichiers pour l’imprimeur.' },
      { cle: 'conseil', titre: 'Heure de direction artistique', image: 'graphiste-regle', prix: 70, duree: 60, description: 'Un regard neuf sur votre projet en cours.' },
    ],
    realisations: [
      { cle: 'cafe', titre: 'Identité d’un café de quartier', image: 'graphiste-cafe' },
      { cle: 'label', titre: 'Pochettes d’un label de jazz', image: 'graphiste-poste' },
      { cle: 'collection', titre: 'Couvertures d’une collection technique', image: 'graphiste-livres' },
    ],
  },
  {
    id: 'josiane', titre: null, prenom: 'Josiane', nom: 'Kouassi', metier: 'Esthéticienne et maquilleuse', metierSlug: 'estheticienne', ville: 'Abidjan', villeSlug: 'abidjan', pays: 'CI', photo: 'esthetique-portrait',
    accroche: 'Maquillage de mariée, soins du visage et beauté des mains, avec des produits adaptés aux peaux noires.',
    services: [
      { cle: 'mariee', titre: 'Maquillage de mariée', image: 'esthetique-teint', prix: 60_000, duree: 120, description: 'Essai une semaine avant, retouches le jour même.' },
      { cle: 'soiree', titre: 'Maquillage de soirée', image: 'esthetique-levres', prix: 20_000, duree: 60, description: 'Teint, yeux et lèvres, tenue longue durée.' },
      { cle: 'visage', titre: 'Soin du visage', image: 'savons', prix: 18_000, duree: 60, description: 'Nettoyage doux, masque et savons artisanaux.' },
      { cle: 'mains', titre: 'Manucure', image: 'manucure', prix: 8_000, duree: 45, description: 'Limage, soin des cuticules et vernis.' },
    ],
    realisations: [
      { cle: 'tournage', titre: 'Maquillage des actrices d’une série', image: 'esthetique-contour' },
      { cle: 'coiffe', titre: 'Mise en beauté pour une fête traditionnelle', image: 'esthetique-coiffe' },
      { cle: 'palette', titre: 'Palette créée pour les teints foncés', image: 'palette-fards' },
    ],
  },
  {
    id: 'alain', titre: null, prenom: 'Alain', nom: 'Djoumessi', metier: 'Mécanicien automobile', metierSlug: 'mecanicien', ville: 'Douala', villeSlug: 'douala', pays: 'CM', photo: 'mecano-portrait',
    accroche: 'Diagnostic honnête, pièces montrées avant et après. Garage à Akwa, dépannage sur route.',
    services: [
      { cle: 'vidange', titre: 'Vidange et filtres', image: 'mecano-huile', prix: 25_000, duree: 60, description: 'Huile et filtre compris pour une citadine.' },
      { cle: 'freins', titre: 'Freins avant ou arrière', image: 'mecano-frein', prix: 30_000, duree: 120, description: 'Main-d’œuvre par essieu, contrôle des disques.' },
      { cle: 'diagnostic', titre: 'Diagnostic moteur', image: 'mecano-capot', prix: 10_000, duree: 45, description: 'Lecture des codes et essai sur route.' },
      { cle: 'moto', titre: 'Révision de moto', image: 'mecano-moto', prix: 12_000, duree: 90, description: 'Chaîne, freins, carburateur et réglages.' },
    ],
    realisations: [
      { cle: 'moteur', titre: 'Réfection complète d’un moteur diesel', image: 'mecano-moteur' },
      { cle: 'taxis', titre: 'Entretien d’une flotte de douze taxis', image: 'mecano-atelier' },
      { cle: 'berline', titre: 'Remise en route d’une berline immobilisée deux ans', image: 'mecano-capot' },
    ],
  },
  {
    id: 'pelagie', titre: null, prenom: 'Pélagie', nom: 'Orou', metier: 'Enseignante, soutien scolaire', metierSlug: 'enseignant-particulier', ville: 'Parakou', villeSlug: 'parakou', pays: 'BJ', photo: 'prof-portrait',
    accroche: 'Mathématiques et français, du primaire au brevet. Des progrès mesurés chaque mois.',
    services: [
      { cle: 'cours', titre: 'Cours particulier à domicile', image: 'prof-eleve', prix: 4_000, duree: 90, description: 'Matériel fourni, compte rendu aux parents.' },
      { cle: 'groupe', titre: 'Soutien en petit groupe', image: 'prof-classe', prix: 10_000, duree: 120, description: 'Prix par mois, deux séances par semaine.' },
      { cle: 'examen', titre: 'Stage de préparation au brevet', image: 'prof-devoirs', prix: 15_000, duree: 240, description: 'Cinq matinées pendant les congés.' },
      { cle: 'niveau', titre: 'Test de niveau', image: 'prof-tableau', prix: 0, duree: 30, description: 'Pour partir du bon point, sans engagement.' },
    ],
    realisations: [
      { cle: 'brevet', titre: 'Dix-huit élèves reçus sur vingt au brevet', image: 'prof-devoirs' },
      { cle: 'plein-air', titre: 'Classe d’été en plein air', image: 'prof-ardoise' },
      { cle: 'arts', titre: 'Atelier d’arts plastiques', image: 'prof-classe' },
    ],
  },
  {
    id: 'hermann', titre: null, prenom: 'Hermann', nom: 'Nguema', metier: 'Infirmier à domicile', metierSlug: 'infirmier', ville: 'Port-Gentil', villeSlug: 'port-gentil', pays: 'GA', photo: 'infirmier-portrait',
    accroche: 'Pansements, injections et prélèvements chez vous, y compris le week-end.',
    services: [
      { cle: 'pansement', titre: 'Pansement à domicile', image: 'infirmier-note', prix: 7_000, duree: 30, description: 'Matériel stérile fourni, suivi noté dans un cahier.' },
      { cle: 'prelevement', titre: 'Prélèvement pour analyses', image: 'infirmier-prelevement', prix: 6_000, duree: 20, description: 'Dès 6 h 30, dépôt au laboratoire de votre choix.' },
      { cle: 'traitement', titre: 'Injection ou perfusion', image: 'infirmier-pharmacie', prix: 5_000, duree: 30, description: 'Sur ordonnance, retrait en pharmacie possible.' },
    ],
    realisations: [
      { cle: 'tournee', titre: 'Tournée du matin auprès de douze patients', image: 'infirmier-note' },
      { cle: 'pharmacie', titre: 'Livraison de traitements aux personnes âgées', image: 'infirmier-pharmacie' },
      { cle: 'formation', titre: 'Formation d’aides-soignants', image: 'infirmier-prelevement' },
    ],
  },
  {
    id: 'arnaud', titre: null, prenom: 'Arnaud', nom: 'Yapi', metier: 'Coach professionnel', metierSlug: 'coach-professionnel', ville: 'Abidjan', villeSlug: 'abidjan', pays: 'CI', photo: 'coach-portrait',
    accroche: 'Prise de poste, prise de parole, reconversion : un cadre clair pour avancer en trois mois.',
    services: [
      { cle: 'seance', titre: 'Séance de coaching individuel', image: 'coach-agenda', prix: 40_000, duree: 75, description: 'Au Plateau ou en visio, exercices entre deux séances.' },
      { cle: 'parole', titre: 'Prise de parole en public', image: 'coach-conference', prix: 65_000, duree: 180, description: 'Groupe de six, passages filmés et retours.' },
      { cle: 'equipe', titre: 'Coaching d’équipe', image: 'coach-groupe', prix: null, description: 'Objectif fixé avec la direction, trois à six séances.' },
    ],
    realisations: [
      { cle: 'startups', titre: 'Préparation de dix start-up à leur présentation', image: 'coach-atelier' },
      { cle: 'jeunes', titre: 'Conférence devant trois cents lycéens', image: 'coach-conference' },
      { cle: 'banque', titre: 'Managers d’une agence bancaire', image: 'coach-groupe' },
    ],
  },
  {
    id: 'yao', titre: null, prenom: 'Yao', nom: 'N’Guessan', metier: 'Menuisier', metierSlug: 'menuisier', ville: 'San-Pédro', villeSlug: 'san-pedro', pays: 'CI', photo: 'bois-portrait',
    accroche: 'Portes, fenêtres et cuisines en bois massif, posées par l’équipe qui les fabrique.',
    services: [
      { cle: 'porte', titre: 'Porte en bois massif', image: 'bois-maillet', prix: 95_000, duree: 120, description: 'Fabrication et pose, quincaillerie comprise.' },
      { cle: 'cuisine', titre: 'Meubles de cuisine', image: 'bois-ponceuse', prix: null, description: 'Mesures sur place et dessin avant accord.' },
      { cle: 'lit', titre: 'Lit double sur mesure', image: 'bois-latte', prix: 130_000, duree: 60, description: 'Teck ou framiré, livraison en trois semaines.' },
    ],
    realisations: [
      { cle: 'ecole', titre: 'Soixante tables-bancs pour une école', image: 'bois-scie' },
      { cle: 'hotel', titre: 'Portes d’un petit hôtel de bord de mer', image: 'bois-maillet' },
      { cle: 'comptoir', titre: 'Comptoir d’un maquis', image: 'bois-ponceuse' },
    ],
  },
]
