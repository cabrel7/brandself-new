// Explorer v5 : vitrines FICTIVES de démonstration (dev/local uniquement, à vider avant le lancement : `pnpm db:seed:explorer:vider`).
// Personnes, textes et prix inventés ; photos : server/db/seed-images (voir CREDITS.md, maquette uniquement).
// Écarts assumés avec la maquette : les pays ouverts à Explorer sont CM, CI, SN, GA, CG et BJ (migration 0039), donc les quatre personnes de pays
// fermés (Kinshasa, Lomé, Ouagadougou, Bamako) sont installées dans une ville ouverte ; les deux personnes SANS photo de la maquette sont absentes
// (la règle de visibilité exige une photo : le monogramme est un repli d'interface, pas une donnée) ; les prix sont tous en XAF (seule devise
// de francs acceptée par la base : XAF, EUR, USD), « dès » n'étant pas modélisé.

export type PaysDemo = 'CM' | 'CI' | 'SN' | 'GA' | 'CG' | 'BJ'

export interface ServiceDemo {
  cle: string
  titre: string
  /** Fichier de server/db/seed-images, sans extension. */
  image: string
  /** Prix en francs ; null = sur devis. */
  prix: number | null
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

export const FUSEAUX_DEMO: Record<PaysDemo, string> = {
  CM: 'Africa/Douala',
  CI: 'Africa/Abidjan',
  SN: 'Africa/Dakar',
  GA: 'Africa/Libreville',
  CG: 'Africa/Brazzaville',
  BJ: 'Africa/Porto-Novo',
}

export const PROFESSIONNELS_DEMO: readonly ProfessionnelDemo[] = [
  {
    id: 'yannick', titre: null, prenom: 'Yannick', nom: 'Ebongue', metier: 'Photographe', metierSlug: 'photographe', ville: 'Douala', villeSlug: 'douala', pays: 'CM', photo: 'photo-portrait',
    accroche: 'Portraits d’entreprise, reportages et mariages. Studio à Bonapriso, déplacements dans tout le Littoral.',
    services: [
      { cle: 'portrait', titre: 'Portrait professionnel en studio', image: 'photo-studio', prix: 45_000, description: 'Une heure de séance, dix photos retouchées.' },
      { cle: 'mariage', titre: 'Reportage de mariage', image: 'photo-terrain', prix: 250_000, description: 'De la préparation à la soirée, galerie privée en ligne.' },
    ],
    realisations: [
      { cle: 'studio', titre: 'Séance portrait en studio pour une créatrice', image: 'photo-studio' },
      { cle: 'terrain', titre: 'Reportage en extérieur pour une ONG', image: 'photo-terrain' },
    ],
  },
  {
    id: 'aissatou', titre: null, prenom: 'Aïssatou', nom: 'Koné', metier: 'Avocate d’affaires', metierSlug: 'avocat', ville: 'Abidjan', villeSlug: 'abidjan', pays: 'CI', photo: 'avocate-portrait',
    accroche: 'Création d’entreprise, contrats commerciaux et accompagnement des PME en zone OHADA.',
    services: [
      { cle: 'statuts', titre: 'Statuts et création de société', image: 'avocate-dossiers', prix: 150_000, description: 'Choix de la forme, rédaction et dépôt.' },
    ],
    realisations: [
      { cle: 'tribune', titre: 'Conférence : créer sa société en zone OHADA', image: 'avocate-tribune' },
      { cle: 'dossiers', titre: 'Accompagnement juridique d’une levée de fonds', image: 'avocate-dossiers' },
    ],
  },
  {
    id: 'moussa', titre: null, prenom: 'Moussa', nom: 'Ndiaye', metier: 'Tailleur', metierSlug: 'couturier', ville: 'Dakar', villeSlug: 'dakar', pays: 'SN', photo: 'couture-portrait',
    accroche: 'Tenues de cérémonie et prêt-à-porter en wax et bazin, sur mesure.',
    services: [
      { cle: 'tenue', titre: 'Tenue de cérémonie sur mesure', image: 'couture-atelier', prix: 35_000, description: 'Deux essayages, tissu fourni ou apporté.' },
    ],
    realisations: [
      { cle: 'atelier', titre: 'Finitions d’une commande de cérémonie à l’atelier', image: 'couture-atelier' },
      { cle: 'machine', titre: 'Chemises en wax pour l’équipe d’un restaurant', image: 'couture-machine' },
      { cle: 'collection', titre: 'L’atelier pendant la collection de fin d’année', image: 'couture-groupe' },
    ],
  },
  {
    id: 'brice', titre: null, prenom: 'Brice', nom: 'Nkodo', metier: 'Développeur web', metierSlug: 'developpeur-web', ville: 'Yaoundé', villeSlug: 'yaounde', pays: 'CM', photo: 'dev-salon',
    accroche: 'Sites et applications pour commerces et associations, paiement mobile intégré.',
    services: [
      { cle: 'site', titre: 'Site vitrine pour un commerce', image: 'dev-orange', prix: 350_000, description: 'Cinq pages, paiement mobile, mise en ligne comprise.' },
    ],
    realisations: [
      { cle: 'appli', titre: 'Application de prise de rendez-vous pour un cabinet', image: 'dev-poste' },
      { cle: 'site', titre: 'Boutique en ligne d’une marque de cosmétiques', image: 'dev-orange' },
    ],
  },
  {
    id: 'mireille', titre: 'dr', prenom: 'Mireille', nom: 'Kabeya', metier: 'Médecin généraliste', metierSlug: 'medecin-generaliste', ville: 'Brazzaville', villeSlug: 'brazzaville', pays: 'CG', photo: 'medecin-blouse',
    accroche: 'Consultations au cabinet et à domicile, suivi des maladies chroniques.',
    services: [
      { cle: 'consult', titre: 'Consultation de médecine générale', image: 'medecin-blouse', prix: 30_000, description: 'Au cabinet ou à domicile, sur réservation.' },
    ],
    realisations: [],
  },
  {
    id: 'kwame', titre: null, prenom: 'Kwame', nom: 'Asante', metier: 'Cuisinier traiteur', metierSlug: null, ville: 'Porto-Novo', villeSlug: 'porto-novo', pays: 'BJ', photo: 'cuisine-flamme',
    accroche: 'Buffets de mariage, repas d’entreprise et cuisine ouest-africaine revisitée.',
    services: [
      { cle: 'traiteur', titre: 'Buffet traiteur pour événements', image: 'cuisine-flamme', prix: 8_000, description: 'Menu composé avec vous, service et vaisselle compris.' },
    ],
    realisations: [
      { cle: 'buffet', titre: 'Buffet de mariage, 200 couverts', image: 'cuisine-marmites' },
      { cle: 'plat', titre: 'Kenkey et poisson frit, menu d’un séminaire', image: 'cuisine-kenkey' },
    ],
  },
  {
    id: 'ibrahim', titre: null, prenom: 'Ibrahim', nom: 'Sawadogo', metier: 'Chef de chantier', metierSlug: 'macon', ville: 'Bouaké', villeSlug: 'bouake', pays: 'CI', photo: 'btp-casque',
    accroche: 'Gros œuvre et suivi de chantier, maisons individuelles et petits immeubles.',
    services: [
      { cle: 'chantier', titre: 'Suivi de chantier, maison individuelle', image: 'btp-equipe', prix: null, description: 'Visites hebdomadaires et compte rendu photo.' },
    ],
    realisations: [
      { cle: 'villa', titre: 'Maison R+1 livrée en onze mois', image: 'btp-maison' },
      { cle: 'fondations', titre: 'Fondations d’un immeuble de trois niveaux', image: 'btp-fouille' },
      { cle: 'equipe', titre: 'Ferraillage avant le coulage d’une dalle', image: 'btp-equipe' },
    ],
  },
  {
    id: 'nadege', titre: null, prenom: 'Nadège', nom: 'Ondo', metier: 'Coiffeuse', metierSlug: 'coiffeur', ville: 'Libreville', villeSlug: 'libreville', pays: 'GA', photo: 'coiffure-portrait',
    accroche: 'Tresses, nattes et soins des cheveux naturels, au salon ou à domicile.',
    services: [
      { cle: 'tresses', titre: 'Tresses et soins naturels', image: 'coiffure-tresses', prix: 12_000, description: 'Au salon ou à domicile, mèches fournies sur demande.' },
    ],
    realisations: [
      { cle: 'tresses', titre: 'Tresses fines, pose en salon', image: 'coiffure-tresses' },
    ],
  },
  {
    id: 'kevin', titre: null, prenom: 'Kévin', nom: 'Adjovi', metier: 'Menuisier ébéniste', metierSlug: 'menuisier', ville: 'Cotonou', villeSlug: 'cotonou', pays: 'BJ', photo: 'menuisier-portrait',
    accroche: 'Meubles sur mesure en bois local : iroko, acajou, teck.',
    services: [
      { cle: 'meuble', titre: 'Meuble sur mesure en bois local', image: 'menuisier-planches', prix: null, description: 'Prise de mesures sur place, plan validé avant fabrication.' },
    ],
    realisations: [
      { cle: 'commode', titre: 'Commode en iroko, finition huilée', image: 'menuisier-meuble' },
      { cle: 'planches', titre: 'Bibliothèque murale sur mesure', image: 'menuisier-planches' },
    ],
  },
  {
    id: 'fatou', titre: null, prenom: 'Fatou', nom: 'Diallo', metier: 'Graphiste', metierSlug: 'graphiste', ville: 'Dakar', villeSlug: 'dakar', pays: 'SN', photo: 'portrait-femme',
    accroche: 'Logos, chartes graphiques et supports imprimés pour les marques qui se lancent.',
    services: [
      { cle: 'logo', titre: 'Logo et charte graphique', image: 'design-ecran', prix: 120_000, description: 'Trois pistes, deux allers-retours, fichiers pour l’impression et le web.' },
    ],
    realisations: [
      { cle: 'identite', titre: 'Identité visuelle d’une boutique de thé', image: 'design-tablette' },
      { cle: 'ecran', titre: 'Affiches d’un festival de musique', image: 'design-ecran' },
    ],
  },
  {
    id: 'olivier', titre: null, prenom: 'Olivier', nom: 'Mbarga', metier: 'Architecte d’intérieur', metierSlug: 'architecte', ville: 'Douala', villeSlug: 'douala', pays: 'CM', photo: 'portrait-homme',
    accroche: 'Aménagement de logements et de bureaux, du plan au choix du mobilier.',
    services: [
      { cle: 'amenag', titre: 'Aménagement d’un séjour', image: 'interieur-deco', prix: 500_000, description: 'Plan, choix des matériaux et du mobilier, suivi des artisans.' },
    ],
    realisations: [
      { cle: 'salon', titre: 'Séjour ouvert, appartement à Bonamoussadi', image: 'interieur-salon' },
      { cle: 'deco', titre: 'Salon et coin lecture, mobilier local', image: 'interieur-deco' },
    ],
  },
  {
    id: 'christelle', titre: 'dr', prenom: 'Christelle', nom: 'Abena', metier: 'Pédiatre', metierSlug: 'pediatre', ville: 'Yaoundé', villeSlug: 'yaounde', pays: 'CM', photo: 'medecin-portrait',
    accroche: 'Suivi des enfants de la naissance à l’adolescence, vaccinations.',
    services: [
      { cle: 'pediatre', titre: 'Consultation pédiatrique', image: 'medecin-portrait', prix: 15_000, description: 'Suivi de croissance et vaccinations.' },
    ],
    realisations: [],
  },
  {
    id: 'linda', titre: null, prenom: 'Linda', nom: 'Asamoah', metier: 'Kinésithérapeute', metierSlug: 'kinesitherapeute', ville: 'Abidjan', villeSlug: 'abidjan', pays: 'CI', photo: 'medecin-cabinet',
    accroche: 'Rééducation après blessure, kinésithérapie du sport et du dos.',
    services: [
      { cle: 'kine', titre: 'Séance de rééducation', image: 'medecin-cabinet', prix: 20_000, description: 'Bilan à la première séance, programme d’exercices.' },
    ],
    realisations: [],
  },
  {
    id: 'mariam', titre: null, prenom: 'Mariam', nom: 'Traoré', metier: 'Artisane, bijoux en perles', metierSlug: null, ville: 'Thiès', villeSlug: 'thies', pays: 'SN', photo: 'artisane-etal',
    accroche: 'Parures en perles de verre et de bois, commandes pour cérémonies.',
    services: [
      { cle: 'bijoux', titre: 'Parure en perles sur commande', image: 'artisane-etal', prix: 15_000, description: 'Collier, bracelet et boucles assortis à la tenue.' },
    ],
    realisations: [
      { cle: 'perles', titre: 'Parures en perles pour une cérémonie', image: 'artisane-etal' },
    ],
  },
  {
    id: 'jeanmarc', titre: null, prenom: 'Jean-Marc', nom: 'Fotso', metier: 'Consultant en stratégie', metierSlug: 'consultant', ville: 'Douala', villeSlug: 'douala', pays: 'CM', photo: 'portrait-jeune',
    accroche: 'Plans d’affaires, organisation et recherche de financement pour les PME.',
    services: [
      { cle: 'strat', titre: 'Atelier de stratégie d’une journée', image: 'dev-cafe', prix: 200_000, description: 'Diagnostic, priorités et plan d’action écrit.' },
    ],
    realisations: [
      { cle: 'strat', titre: 'Plan d’affaires d’une coopérative agricole', image: 'dev-cafe' },
    ],
  },
]
