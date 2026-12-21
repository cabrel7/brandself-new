// Contenu de la page d'accueil marketing (`/`). Données typées : les composants n'écrivent aucun texte en dur.
// Tout ce qui est « exemple » (vitrine de démonstration, témoignages, métiers, villes) est étiqueté comme tel à l'écran.
// Les prix et les limites des plans ne sont PAS ici : ils viennent de `useTarifs()` (règle 4.11).

export interface LienNav {
  libelle: string
  ancre: string
}

export const NAV_LIENS: readonly LienNav[] = [
  { libelle: 'Fonctionnement', ancre: '#trouve' },
  { libelle: 'Votre vitrine', ancre: '#compris' },
  { libelle: 'Tarifs', ancre: '#tarifs' },
  { libelle: 'FAQ', ancre: '#faq' },
]

export const ROUTE_CONNEXION = '/connexion'
export const ROUTE_EXEMPLE = '/dr-cabrel'

/** Images de démonstration (photos provisoires de banque d'images, à remplacer ou à licencier avant la production). */
export const IMAGES = {
  // Les photos sont décoratives sur la page d'accueil (cadres `role="img"` ou cartes qui écrivent déjà le métier) : les composants
  // écrivent `alt=""`. Ces textes ne servent que si une photo devenait porteuse d'information ; ils disent qu'il s'agit d'un exemple.
  medecin: { src: '/landing/doc.jpg', alt: 'Portrait d’exemple d’un médecin' },
  medecine: { src: '/landing/med.jpg', alt: 'Portrait d’exemple d’une médecin' },
  avocat: { src: '/landing/avo.jpg', alt: 'Portrait d’exemple d’un avocat' },
  coach: { src: '/landing/coa.jpg', alt: 'Portrait d’exemple d’un coach' },
  photographe: { src: '/landing/pho.jpg', alt: 'Portrait d’exemple d’un photographe' },
  stethoscope: { src: '/landing/ste.jpg', alt: 'Photo d’exemple d’un stéthoscope' },
  google: { src: '/landing/google.svg', alt: 'Google' },
} as const

export interface ServiceDemo {
  titre: string
  description: string
  /** Durée ou nombre de séances : source unique, reprise par la carte du service et par l'agenda de démonstration. */
  duree: string
  prix: string
  /** « 45 min · 15 000 XAF » */
  meta: string
  /** Type de service de la vitrine réelle : il fixe la pastille et le libellé du bouton (`#shared/services`). */
  type: 'rdv' | 'accompagnement'
  image: keyof typeof IMAGES
}

export interface RealisationDemo {
  titre: string
  description: string
  /** Nombre de réalisations annoncé par le lien « Voir toutes les réalisations ». */
  total: number
  image: keyof typeof IMAGES
}

export interface TemoignageDemo {
  citation: string
  nom: string
  contexte: string
}

/** Action rapide de la page « lien en bio » (grille sous le bouton de réservation). */
export interface ActionLienBioDemo {
  cle: string
  libelle: string
  icone: string
}

/** Lien rond sous « Suivez-moi » : réseau ou coordonnée. */
export interface ReseauLienBioDemo {
  cle: string
  libelle: string
  icone: string
}

export const SERVICES_DEMO: readonly ServiceDemo[] = [
  { titre: 'Consultation de cardiologie', description: 'Examen clinique, électrocardiogramme et compte rendu remis le jour même.', duree: '45 min', prix: '15 000 XAF', meta: '45 min · 15 000 XAF', type: 'rdv', image: 'medecin' },
  { titre: 'Bilan cardiovasculaire complet', description: 'Échographie cardiaque, épreuve d’effort et prise de sang, résultats commentés.', duree: '60 min', prix: '35 000 XAF', meta: '60 min · 35 000 XAF', type: 'rdv', image: 'medecine' },
  { titre: 'Suivi après infarctus', description: 'Six séances sur trois mois : traitement, activité physique et alimentation.', duree: '6 séances', prix: '60 000 XAF', meta: '6 séances · 60 000 XAF', type: 'accompagnement', image: 'stethoscope' },
]

export const REALISATION_DEMO: RealisationDemo = {
  titre: 'Unité de cathétérisme, CHU de Douala',
  description: 'Mise en place d’une unité de cardiologie interventionnelle : choix du matériel, formation de l’équipe, premiers patients pris en charge en trois mois.',
  total: 3,
  image: 'stethoscope',
}

export const TEMOIGNAGES_DEMO: readonly TemoignageDemo[] = [
  { citation: 'J’ai enfin compris mon traitement. Le docteur a pris le temps de tout m’expliquer, et j’ai réservé en deux minutes depuis mon téléphone.', nom: 'Armand T.', contexte: 'Patient suivi depuis 2022' },
  { citation: 'Un confrère d’une grande rigueur : des comptes rendus clairs, qui arrivent vite.', nom: 'Dr Sandrine M.', contexte: 'Médecin généraliste' },
  { citation: 'Ponctuelle, à l’écoute, rassurante. Je recommande.', nom: 'Mireille K.', contexte: 'Patiente' },
]

/**
 * Réseaux du Dr Cabrel Nguesso, sous « Suivez-moi » du cadre « lien en bio ». Les icônes sont celles de la vraie page (`LienBioReseaux`).
 */
export const RESEAUX_DEMO = [
  { cle: 'linkedin', libelle: 'LinkedIn', icone: 'i-ph-linkedin-logo' },
  { cle: 'instagram', libelle: 'Instagram', icone: 'i-ph-instagram-logo' },
  { cle: 'email', libelle: 'E-mail', icone: 'i-ph-envelope-simple' },
] as const satisfies readonly ReseauLienBioDemo[]

/**
 * Page « lien en bio » d'exemple : mêmes éléments que la vraie page (`/@nom`), dans le même ordre.
 * Le scénario reprend le Dr Cabrel Nguesso : rendez-vous, services, WhatsApp, LinkedIn, Instagram, e-mail.
 */
export const LIEN_BIO_DEMO = {
  nom: 'Dr Cabrel Nguesso',
  metierVille: 'Cardiologue · Douala',
  image: 'medecin',
  reserver: 'Prendre rendez-vous',
  actions: [
    { cle: 'whatsapp', libelle: 'WhatsApp', icone: 'i-ph-whatsapp-logo' },
    { cle: 'localisation', libelle: 'Douala', icone: 'i-ph-map-pin' },
    { cle: 'vitrine', libelle: 'Site web', icone: 'i-ph-globe' },
  ] satisfies readonly ActionLienBioDemo[],
  services: 'Voir mes services',
  reseaux: RESEAUX_DEMO,
} as const

export interface EtapeComprise {
  titre: string
  description: string
  points: readonly [string, string, string]
}

export const ETAPES_COMPRIS: readonly EtapeComprise[] = [
  {
    titre: 'Vos services',
    description: 'Chaque service a sa page : ce qu’il comprend, la durée, le prix. Le visiteur sait tout avant de réserver.',
    points: ['Une description claire et ce qui est inclus', 'Durée et tarif affichés', 'Un bouton pour réserver, sur chaque service'],
  },
  {
    titre: 'Vos réalisations',
    description: 'Vos travaux en images, avec votre rôle, le lieu et l’année. On voit ce que vous avez fait, pas seulement ce que vous dites faire.',
    points: ['Plusieurs photos par réalisation', 'Votre rôle et le contexte', 'Les trois plus belles en tête de vitrine'],
  },
  {
    titre: 'Vos témoignages',
    description: 'La parole de ceux que vous avez accompagnés, avec leur prénom et leur situation. Vous choisissez ce qui s’affiche.',
    points: ['Une citation, un nom, un contexte', 'Vous en mettez en avant, vous en masquez', 'Seuls les témoignages actifs sont visibles'],
  },
  {
    titre: 'Votre lien en bio',
    description: 'Une seule adresse à coller dans Instagram, TikTok ou WhatsApp : votre rendez-vous, vos services et vos coordonnées, à portée de pouce.',
    points: ['Prendre rendez-vous en un geste', 'Vos réseaux et votre WhatsApp', 'Une adresse courte, facile à retenir'],
  },
]

export interface MetierDemo {
  metier: string
  ville: string
  phrase: string
  image: keyof typeof IMAGES
}

export const METIERS_DEMO: readonly MetierDemo[] = [
  { metier: 'Cardiologue', ville: 'Douala', phrase: 'Consultations, bilans, suivi : on réserve en ligne.', image: 'medecin' },
  { metier: 'Médecin', ville: 'Yaoundé', phrase: 'Horaires, tarifs et prise de rendez-vous au même endroit.', image: 'medecine' },
  { metier: 'Avocat', ville: 'Abidjan', phrase: 'Domaines d’intervention, honoraires, premier contact.', image: 'avocat' },
  { metier: 'Coach', ville: 'Dakar', phrase: 'Séances, ateliers et agenda partagé.', image: 'coach' },
  { metier: 'Photographe', ville: 'Libreville', phrase: 'Réalisations en grand, devis en un message.', image: 'photographe' },
]

export interface QuestionFaq {
  question: string
  reponse: string
}

export const FAQ: readonly QuestionFaq[] = [
  { question: 'Combien ça coûte ?', reponse: 'Gratuit pour commencer. Le plan payant lève les limites.' },
  { question: 'Faut-il un mot de passe ?', reponse: 'Non. Vous recevez un code par e-mail ou par téléphone.' },
  { question: 'Comment mes clients me trouvent-ils ?', reponse: 'Sur Google : chaque vitrine a son titre, sa description et son adresse.' },
  { question: 'Mes clients peuvent-ils réserver ?', reponse: 'Oui. Ils choisissent un service, un jour et une heure.' },
  { question: 'Puis-je choisir mon adresse ?', reponse: 'Oui, tant qu’elle est libre : jesuis.pro/votre-nom.' },
  { question: 'Et sur téléphone ?', reponse: 'Les vitrines sont pensées d’abord pour le téléphone.' },
]

/** Exemples d'adresses qui défilent dans le champ du hero (placeholder). */
export const ADRESSES_EXEMPLES: readonly string[] = ['dr-nom', 'maitre-nom', 'prenom-coach', 'studio-photo']

/**
 * Page d'accueil de la vitrine d'exemple montrée dans le navigateur factice de « Être trouvé » : celle où mène le résultat Google
 * « jesuis.pro/nom » (en-tête et navigation, présentation, prochain créneau, services à la une, réalisation, témoignage, pied).
 * Tout est fictif : le professionnel, le créneau, la réalisation et le témoignage d'exemple. Les services viennent de `SERVICES_DEMO`
 * et la réalisation de `REALISATION_DEMO`.
 */
export const VITRINE_GOOGLE_DEMO = {
  nom: 'Dr Cabrel Nguesso',
  metier: 'Cardiologue',
  ville: 'Douala',
  pays: 'Cameroun',
  accroche: 'Votre cœur mérite un suivi attentif, près de chez vous.',
  // Libellés de navigation de la vraie vitrine (Services, Réalisations, Agenda, Contact) et bouton de réservation.
  navigation: ['Services', 'Réalisations', 'Agenda', 'Contact'],
  reserverNav: 'Réserver',
  reserver: 'Prendre rendez-vous',
  whatsapp: 'Écrire sur WhatsApp',
  // Espace insécable dans l'heure : « 9 h » ne se coupe jamais entre le chiffre et « h » (comme la vraie page).
  creneau: { etiquette: 'Prochain créneau', quand: 'Mardi, 9\u00a0h', action: 'Réserver' },
  services: { surtitre: 'Services · à la une', titre: 'Ce que je propose', tous: 'Voir tous les services' },
  realisation: { surtitre: 'Réalisations', titre: 'À la une', toutes: 'Voir toutes les réalisations' },
  temoignage: { surtitre: 'Témoignages', titre: 'À la une', autres: 'Lire d’autres avis' },
  pied: { navigation: 'Navigation', contact: 'Contact', contacter: 'Me contacter', email: 'contact@exemple.pro', annee: '2026' },
} as const
