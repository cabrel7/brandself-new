/**
 * Explorer v1 (annuaire) : constantes et règles pures partagées entre le serveur, la base et l'interface.
 * Aucune dépendance : ce fichier est importé côté serveur ET côté application.
 */

/** Une page de catégorie ou de lieu n'est indexable qu'à partir de ce nombre de vitrines visibles. */
export const EXPLORER_SEUIL_INDEXATION = 3
/** Nombre de vitrines par page de liste. */
export const EXPLORER_PAR_PAGE = 24
/** Page maximale accessible (au-delà : 422). */
export const EXPLORER_PAGES_MAX = 20
/** Délai entre la prévenance du professionnel et son apparition automatique. */
export const EXPLORER_PREVENANCE_JOURS = 14
/** Nombre de nouveautés affichées sur l'accueil d'Explorer. */
export const EXPLORER_NOUVEAUTES = 8
/** Longueur de la recherche, après rognage. */
export const EXPLORER_RECHERCHE_MIN = 2
export const EXPLORER_RECHERCHE_MAX = 80
/** Nombre maximal de catégories proposées en tête des résultats d'une recherche. */
export const EXPLORER_RECHERCHE_CATEGORIES_MAX = 5
/** Limite de requêtes publiques (par minute et par adresse IP). */
export const EXPLORER_LIMITE_PAR_MINUTE = 60
/** Durée du cache des compteurs (catégories et lieux), en secondes. */
export const EXPLORER_COMPTEURS_TTL_SECONDES = 120
/** Clé Redis des compteurs. */
export const EXPLORER_COMPTEURS_CLE = 'explorer:compteurs:v1'
/** Occurrence de l'e-mail de prévenance (une seule fois par vitrine). */
export const EXPLORER_PREVENANCE_OCCURRENCE = 'EXPLORER:V1'
/** Source de visite attribuée aux vitrines ouvertes depuis Explorer. */
export const EXPLORER_SOURCE_VISITE = 'explorer'
/** Préfixe des pages d'Explorer. */
export const EXPLORER_CHEMIN = '/explorer'

/** Niveaux de la taxonomie : domaine, catégorie, métier. */
export const EXPLORER_NIVEAUX = [1, 2, 3] as const
export type ExplorerNiveau = (typeof EXPLORER_NIVEAUX)[number]
export const EXPLORER_NIVEAU_METIER: ExplorerNiveau = 3

/** Format d'un slug de catégorie ou de ville (identique à `services_slug_format_check`). */
export const EXPLORER_SLUG_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const EXPLORER_SLUG_LONGUEUR_MAX = 80

/** Types d'e-mails transactionnels d'Explorer. */
export const EXPLORER_TYPES_EMAIL = [
  'utilisateur_explorer_prevenance',
  'utilisateur_explorer_exclue',
  'utilisateur_explorer_retablie',
] as const
export type ExplorerTypeEmail = (typeof EXPLORER_TYPES_EMAIL)[number]

/**
 * Normalisation des termes de recherche : sans accents, en minuscules, espaces réduits.
 * Doit rester identique à `lower(f_unaccent(...))` côté PostgreSQL (un test de corpus le garantit).
 */
export function normaliserTerme(terme: string): string {
  return terme
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/œ/giu, 'oe')
    .replace(/æ/giu, 'ae')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim()
}

/** Ce qui manque à une vitrine pour apparaître dans Explorer. */
export const EXPLORER_MANQUES = ['publication', 'photo', 'nom', 'metier', 'lieu', 'accroche', 'service'] as const
export type ManqueExplorer = (typeof EXPLORER_MANQUES)[number]

/** Données minimales d'une vitrine pour décider de son éligibilité. */
export interface SourceExplorable {
  /** Publiée, non bloquée par l'administration, propriétaire non suspendu (`sqlVitrinePublique`). */
  publique: boolean
  photo: boolean
  prenom: string | null
  nom: string | null
  /** Métier rattaché à un métier de niveau 3 actif dont les ancêtres sont actifs. */
  metierRattache: boolean
  ville: string | null
  /** Le pays de la vitrine est ouvert à Explorer. */
  paysOuvert: boolean
  accroche: string | null
  servicesActifs: number
}

export interface EvaluationExplorable {
  eligible: boolean
  manques: ManqueExplorer[]
}

function renseigne(valeur: string | null): boolean {
  return valeur !== null && valeur.trim() !== ''
}

/**
 * Jumeau TypeScript du prédicat SQL `sqlVitrineExplorable` : ce que la vitrine doit avoir pour apparaître.
 * Sert au studio (« ce qu'il vous manque ») ; la base reste l'autorité pour les listes.
 * L'ouverture (`explorer_ouvert_le`) et l'exclusion ne sont pas des « manques » : ce sont des états.
 */
export function evaluerExplorable(source: SourceExplorable): EvaluationExplorable {
  const manques: ManqueExplorer[] = []
  if (!source.publique) manques.push('publication')
  if (!source.photo) manques.push('photo')
  if (!renseigne(`${source.prenom ?? ''}${source.nom ?? ''}`)) manques.push('nom')
  if (!source.metierRattache) manques.push('metier')
  if (!renseigne(source.ville) || !source.paysOuvert) manques.push('lieu')
  if (!renseigne(source.accroche)) manques.push('accroche')
  if (source.servicesActifs < 1) manques.push('service')
  return { eligible: manques.length === 0, manques }
}

/** Une page de liste est indexable si elle porte assez de vitrines et qu'elle n'est pas une page suivante. */
export function listeIndexable(total: number, page: number): boolean {
  return page === 1 && total >= EXPLORER_SEUIL_INDEXATION
}

/** Chemins publics d'Explorer (source unique des liens). */
export function cheminCategorie(slug: string): string {
  return `${EXPLORER_CHEMIN}/categories/${slug}`
}
export function cheminLieu(pays: string, ville?: string): string {
  const base = `${EXPLORER_CHEMIN}/lieux/${pays.toLowerCase()}`
  return ville === undefined ? base : `${base}/${ville}`
}
