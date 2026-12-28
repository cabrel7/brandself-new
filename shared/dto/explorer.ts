import type { MediaDTO } from './media'
import type { ManqueExplorer } from '../explorer'

/**
 * Explorer v1 : formes des réponses. Jamais d'e-mail, de téléphone ni de WhatsApp : uniquement ce que la
 * vitrine publique montre déjà.
 */

export interface CarteVitrineDTO {
  username: string
  nomAffiche: string
  metier: string
  ville: string | null
  accroche: string
  photo: MediaDTO
}

/** Réalisation montrée sur la fiche d'un professionnel (au plus FICHE_REALISATIONS_MAX). */
export interface MiniRealisationExplorerDTO {
  slug: string
  titre: string
  image: MediaDTO
}

/** Service montré sur la fiche d'un professionnel (au plus FICHE_SERVICES_MAX). Prix en unité mineure. */
export interface MiniServiceExplorerDTO {
  titre: string
  tarif: 'gratuit' | 'payant' | 'devis'
  prixMontant: number | null
  prixDevise: string | null
}

/** Service montré sur une carte de résultat. `prix` en unité mineure de `devise` ; `prix` et `devise` sont null si `tarif` n'est pas « payant ». */
export interface ServiceCorrespondantExplorerDTO {
  titre: string
  tarif: 'gratuit' | 'payant' | 'devis'
  prix: number | null
  devise: string | null
  /** Durée en minutes ; null si le service n'en a pas. */
  duree: number | null
}

/** Carte d'un résultat de recherche : de quoi choisir sans ouvrir la vitrine. Les deux champs sont ABSENTS (jamais null) s'il n'y a rien à montrer. */
export interface CarteResultatExplorerDTO extends CarteVitrineDTO {
  /**
   * Service actif qui répond à la recherche : celui dont le titre reprend le plus de mots cherchés ; à défaut, si la vitrine exerce le métier cherché, celui
   * mis en avant ou le moins cher. ABSENT dans les autres cas (vitrine trouvée par son nom, sa ville ou son accroche ; recherche d'un lieu seul).
   */
  serviceCorrespondant?: ServiceCorrespondantExplorerDTO
  /** Une réalisation active avec image (mise en avant d'abord). */
  realisationVignette?: MiniRealisationExplorerDTO
}

/** Carte enrichie : portrait + ses réalisations et ses services (page Professionnels, « À la une »). */
export interface FicheProfessionnelExplorerDTO extends CarteVitrineDTO {
  realisations: MiniRealisationExplorerDTO[]
  services: MiniServiceExplorerDTO[]
  /** Domaine (niveau 1) du métier. Toujours présent dans les réponses de l'API ; null : métier non rattaché à la liste d'Explorer. */
  domaine?: ElementFilDTO | null
}

export const FICHE_REALISATIONS_MAX = 2
export const FICHE_SERVICES_MAX = 2

/**
 * Accueil : au plus ce nombre d'éléments d'une MÊME vitrine dans une rangée (services, réalisations), et les éléments de vitrines
 * différentes sont entrelacés (jamais deux services d'une même personne qui se suivent tant qu'une autre vitrine peut passer entre).
 */
export const ACCUEIL_PAR_VITRINE_MAX = 2
/** Accueil : visages montrés sous le champ de recherche = les premières `nouveautes`. L'interface DOIT lire cette valeur : les rangées suivantes en dépendent. */
export const ACCUEIL_VISAGES_MAX = 5
/** Une rangée de l'accueil n'est affichée qu'à partir de ce nombre d'éléments (sinon elle paraît vide). */
export const ACCUEIL_RANGEE_MIN = 3

/**
 * Entrée « Explorer par besoin » : configuration éditoriale (shared/explorer-besoins.ts), PAS une table.
 * `nombre` = vitrines visibles des domaines liés. `visuel` = fichier de /explorer/besoins/<visuel>.webp.
 */
export interface BesoinExplorerDTO {
  slug: string
  libelle: string
  description: string
  icone: string
  visuel: string
  nombre: number
  /** Domaine principal vers lequel mène la tuile ; null = recherche. */
  domaineSlug: string | null
}

/** Sélection éditoriale (shared/explorer-besoins.ts) : un projet qui demande plusieurs métiers. */
export interface SelectionExplorerDTO {
  slug: string
  titre: string
  description: string
  metiers: ElementFilDTO[]
  nombre: number
}

export interface ElementFilDTO {
  slug: string
  libelle: string
}

export interface EnfantExplorerDTO extends ElementFilDTO {
  /** Nombre de vitrines visibles dans le sous-arbre. */
  nombre: number
}

export interface PageListeDTO {
  titre: string
  description: string | null
  fil: ElementFilDTO[]
  enfants: EnfantExplorerDTO[]
  vitrines: CarteVitrineDTO[]
  total: number
  page: number
  pages: number
  /** Page 1 avec assez de vitrines : sinon la page porte `noindex, follow`. */
  indexable: boolean
  /** Au plus LISTE_REALISATIONS_MAX réalisations (LISTE_PAR_VITRINE_MAX par vitrine, entrelacées), prises dans TOUTE la liste : identiques sur chaque page. */
  realisations: RealisationExplorerDTO[]
  /** Ville ou pays seulement (absent pour une catégorie) : métiers rattachés, comptés sur TOUTE la liste, les plus nombreux d'abord. */
  metiersPresents?: EnfantExplorerDTO[]
}

export const LISTE_REALISATIONS_MAX = 8
export const LISTE_PAR_VITRINE_MAX = 2

export interface LieuExplorerDTO {
  pays: string
  ville: string | null
  slug: string
  libelle: string
  nombre: number
}

/** Vitrine qui porte un service ou une réalisation affichés dans Explorer. */
export interface VitrineLieeExplorerDTO {
  username: string
  nomAffiche: string
  metier: string
  ville: string | null
}

/** Réalisation d'une vitrine visible : l'image mène toujours à la vitrine de son auteur. */
export interface CarteRealisationExplorerDTO {
  slug: string
  titre: string
  image: MediaDTO
  vitrine: VitrineLieeExplorerDTO
}

/** Réalisation avec le portrait et le domaine de son auteur (page Réalisations, pages de ville, de pays et de catégorie). */
export interface RealisationExplorerDTO extends CarteRealisationExplorerDTO {
  vitrine: VitrineLieeExplorerDTO & { photo: MediaDTO }
  /** Domaine (niveau 1) du métier de l'auteur ; null : métier non rattaché. */
  domaine: ElementFilDTO | null
}

/**
 * Nombre d'éléments de la liste (services, professionnels ou réalisations) pour chaque choix, sous les AUTRES filtres en cours et jamais sous le sien :
 * `nombre` est le `total` obtenu en prenant ce choix ; 0 = impasse, à désactiver. Listes complètes, présentes sur toutes les pages.
 */
export interface FacettesExplorerDTO {
  /** Tous les domaines actifs, dans l'ordre de la taxonomie. */
  domaines: EnfantExplorerDTO[]
  /** Tous les pays ouverts (`ville: null`) puis toutes leurs villes ; dans chaque groupe, les plus fournis d'abord. */
  lieux: LieuExplorerDTO[]
}

/** Service actif d'une vitrine visible. Le prix est en unité mineure de sa devise (XAF et XOF : francs). */
export interface VitrineServiceExplorerDTO extends VitrineLieeExplorerDTO {
  /** Portrait du professionnel (sa photo de profil, déjà publique). */
  photo?: MediaDTO
  /** Code pays (majuscules) et slug de la ville reconnue : de quoi filtrer les services par lieu. `null` : ville non reconnue. */
  pays?: string
  villeSlug?: string | null
}

export interface CarteServiceExplorerDTO {
  slug: string
  titre: string
  inclus: string[]
  dureeMin: number | null
  tarif: 'gratuit' | 'payant' | 'devis'
  prixMontant: number | null
  prixDevise: string | null
  /** Image PROPRE du service ; null s'il n'en a pas (jamais la photo de profil : l'interface montre alors un fond de couleur). */
  image: MediaDTO | null
  vitrine: VitrineServiceExplorerDTO
  /** Domaine (niveau 1) du métier de la vitrine ; `null` : métier non rattaché à la liste d'Explorer. */
  domaine?: ElementFilDTO | null
}

/** Un domaine et quelques-uns de ses services (page Services) : au plus RAYON_SERVICES_MAX, RAYON_PAR_VITRINE_MAX par vitrine. */
export interface RayonServicesExplorerDTO extends ElementFilDTO {
  /** Nombre de services actifs du domaine (pas seulement ceux de `services`). */
  nombre: number
  /**
   * Photo qui illustre le domaine (page Domaines) : une RÉALISATION d'une de ses vitrines, donc un travail montré par quelqu'un du domaine, jamais l'image d'un service
   * (souvent un simple décor). D'abord chez qui affiche exactement un métier du domaine (« Graphiste » avant « Graphiste indépendant »), puis la mise en avant, puis la
   * première de la vitrine la plus ancienne : stable d'un jour à l'autre. ABSENTE si le domaine n'a aucune réalisation avec image. Le sujet de la photo reste le choix du professionnel : il n'est pas vérifié.
   */
  photo?: MediaDTO
  services: CarteServiceExplorerDTO[]
}

export const RAYON_SERVICES_MAX = 5
export const RAYON_PAR_VITRINE_MAX = 2
/** Services gratuits montrés à part sur la page Services. */
export const SERVICES_GRATUITS_MAX = 4

/**
 * Accueil, dans l'ordre d'affichage : visages (les ACCUEIL_VISAGES_MAX premières `nouveautes`), `aLaUne`, `voisines`, `realisations`, `services`. Une vitrine déjà
 * montrée plus haut ne revient dans une rangée que s'il n'y a pas assez d'autres vitrines pour la remplir. Changer cet ordre à l'écran demande de le changer ici.
 */
export interface AccueilExplorerDTO {
  /** Listes COMPLÈTES : tous les domaines actifs, tous les pays ouverts et leurs villes actives, même à 0 vitrine (`nombre` peut valoir 0). */
  domaines: EnfantExplorerDTO[]
  lieux: LieuExplorerDTO[]
  nouveautes: CarteVitrineDTO[]
  /** Dernières réalisations des vitrines visibles (vide tant qu'il n'y en a pas). */
  realisations: CarteRealisationExplorerDTO[]
  /** Besoins qui ont au moins une vitrine (config éditoriale + comptage). Vide ⇒ la rangée n'est pas affichée. */
  besoins: BesoinExplorerDTO[]
  /** Vitrine du jour (rotation déterministe parmi les visibles avec photo + réalisation) ; null sinon. */
  aLaUne: FicheProfessionnelExplorerDTO | null
  /** Deux autres fiches pour accompagner « À la une » (vide si moins de 3 vitrines au total). */
  voisines: FicheProfessionnelExplorerDTO[]
  /** Services récents des vitrines visibles (carrousel). */
  services: CarteServiceExplorerDTO[]
  /** Sélections éditoriales dont les métiers ont au moins une vitrine. */
  selections: SelectionExplorerDTO[]
}

/** Liste des professionnels, ordonnée par `tri` : le client regroupe les lignes consécutives. */
export interface PageProfessionnelsExplorerDTO {
  vitrines: FicheProfessionnelExplorerDTO[]
  /**
   * Clé de regroupement OPAQUE de chaque ligne de `vitrines` (même longueur, même ordre) : le métier ou la
   * ville NORMALISÉS (`normaliserTerme` : casse et accents ignorés, comme le tri) ou la lettre du nom de
   * famille selon `tri`, ou le slug du domaine (`tri=domaine`) ; null si la ville ou le domaine est inconnu. Deux lignes sont dans le même groupe si et seulement
   * si leurs clés sont égales, et les groupes restent contigus. Ne JAMAIS l'afficher : le titre d'un groupe
   * est le `metier`, la `ville` (« Sans ville » si null), le `domaine.libelle` ou la lettre de la première ligne du groupe.
   */
  groupes: Array<string | null>

  total: number
  page: number
  pages: number
  facettes: FacettesExplorerDTO
}

/** Tranche de budget (XAF et XOF seulement : même valeur) : nombre de services dont le prix de départ y entre. */
export interface TrancheBudgetExplorerDTO {
  cle: 'moins-25000' | '25000-100000' | 'plus-100000'
  nombre: number
}

/**
 * `tranches` : seuls les prix en francs (XAF, XOF) y entrent. Un prix en euros ou en dollars (en centimes) n'est dans aucune : en France, les trois valent 0.
 */
export interface FacettesServicesExplorerDTO extends FacettesExplorerDTO {
  tranches: TrancheBudgetExplorerDTO[]
}

export interface PageServicesExplorerDTO {
  services: CarteServiceExplorerDTO[]
  total: number
  page: number
  pages: number
  /** Page 1 seulement (`[]` ensuite) : identique à `facettes.tranches`, conservé pour l'interface actuelle. */
  tranches: TrancheBudgetExplorerDTO[]
  facettes: FacettesServicesExplorerDTO
  /** Page 1 sans aucun filtre seulement : les domaines qui ont des services, dans l'ordre de la taxonomie, avec une sélection du jour. */
  rayons?: RayonServicesExplorerDTO[]
  /** Page 1 sans aucun filtre seulement : services gratuits (au plus SERVICES_GRATUITS_MAX). */
  gratuits?: CarteServiceExplorerDTO[]
}

/** `GET /api/explorer/realisations` : rotation du jour, vitrines entrelacées. Page au-delà de la dernière : 404 `REALISATION_INTROUVABLE`. */
export interface PageRealisationsExplorerDTO {
  realisations: RealisationExplorerDTO[]
  total: number
  page: number
  pages: number
  facettes: FacettesExplorerDTO
}

/**
 * Lieu écrit dans la saisie et appliqué comme filtre : une ville OU un pays, jamais les deux ; `{}` si rien n'est reconnu, si `pays` ou `ville` est envoyé,
 * ou avec `lieu=partout`. Codes pays en majuscules. Toujours un lieu ouvert à Explorer : un pays fermé reste un mot cherché comme les autres.
 */
export interface FiltresDetectesExplorerDTO {
  ville?: { slug: string, libelle: string, pays: string }
  pays?: { code: string, libelle: string }
}

/**
 * Résultats triés par pertinence : personne dont le nom contient toute la saisie, métier affiché, catégorie du métier, synonyme, métier voisin, texte ;
 * la rotation du jour départage les égalités. Les champs facultatifs sont ABSENTS (jamais null) quand ils n'ont rien à dire.
 */
export interface RechercheDTO {
  /**
   * Texte réellement cherché, dans l'écriture de la personne (casse et accents gardés), SANS le lieu reconnu ni le mot qui l'introduit :
   * « Photographe à Duala » donne « Photographe ». Vide si la saisie n'est qu'un lieu. Avec `lieu=partout`, `pays` ou `ville` : la saisie telle qu'envoyée.
   */
  terme: string
  resultats: CarteResultatExplorerDTO[]
  total: number
  page: number
  pages: number
  categories: ElementFilDTO[]
  filtresDetectes: FiltresDetectesExplorerDTO
  /** Un lieu est demandé (envoyé ou reconnu) et personne n'y répond : `total` vaut 0, montrer `ailleurs`. */
  sansResultatLocal: boolean
  /** Le même métier ailleurs (même pays d'abord), au plus EXPLORER_AILLEURS_MAX ; vide si `sansResultatLocal` est faux ou si personne ne l'exerce. */
  ailleurs: CarteResultatExplorerDTO[]
  /**
   * Personne ne répond (`resultats` et `ailleurs` vides) : le métier ou le terme réel d'Explorer le plus ressemblant, en minuscules (« mariage » pour
   * « massage »), à proposer comme nouvelle saisie. Toujours pris dans la liste d'Explorer et exercé par au moins une vitrine visible.
   */
  suggestion?: string
  /** `true` : personne ne répond à TOUS les mots ; `resultats` (ou `ailleurs`) ne répondent qu'aux plus parlants. À annoncer. */
  resultatsProches?: boolean
}

export interface MetierExplorerDTO {
  id: string
  libelle: string
  chemin: string
}

export interface StudioExplorerDTO {
  /** Position de l'interrupteur : le professionnel veut apparaître. */
  interrupteur: boolean
  /** La vitrine est visible dans Explorer en ce moment. */
  visible: boolean
  /** Date (ISO 8601) d'ouverture à Explorer ; null si le professionnel s'est retiré ou n'a jamais été ouvert. */
  ouvertLe: string | null
  exclusion: { motif: string } | null
  manques: ManqueExplorer[]
  metier: MetierExplorerDTO | null
  /** Ville reconnue dans la liste d'Explorer ; null si la ville saisie n'est pas reconnue. */
  villeReconnue: string | null
  paysOuvert: boolean
  /**
   * L'avis « votre vitrine apparaît dans Explorer » reste à montrer : vitrine ouverte par défaut, sans décision du professionnel
   * (`explorer_choisi_le` NULL), avis pas encore vu et vitrine non exclue. Aucun e-mail ni délai.
   */
  avisAVoir: boolean
}
