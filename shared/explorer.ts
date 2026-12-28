/**
 * Explorer v1 (annuaire) : constantes et règles pures partagées entre le serveur, la base et l'interface.
 * Aucune dépendance d'exécution (imports de types seulement) : ce fichier est importé côté serveur ET côté application.
 */
import type { StudioExplorerDTO } from './dto/explorer'

/** Une page de catégorie ou de lieu n'est indexable qu'à partir de ce nombre de vitrines visibles. */
export const EXPLORER_SEUIL_INDEXATION = 3
/** Nombre de vitrines par page de liste. */
export const EXPLORER_PAR_PAGE = 24
/** Page maximale accessible (au-delà : 422). */
export const EXPLORER_PAGES_MAX = 20
/** Nombre de pages d'une liste de `total` éléments, plafonné à la page maximale accessible (`total` reste le nombre réel). */
export function pagesExplorer(total: number): number {
  return Math.min(EXPLORER_PAGES_MAX, Math.max(1, Math.ceil(total / EXPLORER_PAR_PAGE)))
}
/** Délai entre la prévenance du professionnel et son apparition automatique. */
export const EXPLORER_PREVENANCE_JOURS = 14
/** Nombre de nouveautés affichées sur l'accueil d'Explorer. */
export const EXPLORER_NOUVEAUTES = 8
/** Nombre de réalisations affichées sur l'accueil d'Explorer. */
export const EXPLORER_REALISATIONS_ACCUEIL = 8
/** Tris de la liste des professionnels (défaut : `nom`). `domaine` : ordre de la taxonomie, métiers non rattachés à la fin. */
export const EXPLORER_TRIS_PROFESSIONNELS = ['nom', 'metier', 'ville', 'domaine'] as const
export type ExplorerTriProfessionnels = (typeof EXPLORER_TRIS_PROFESSIONNELS)[number]
/** Tris de la liste des services (défaut : `recents`). */
export const EXPLORER_TRIS_SERVICES = ['recents', 'prix-asc', 'prix-desc'] as const
export type ExplorerTriServices = (typeof EXPLORER_TRIS_SERVICES)[number]
/** Bornes des tranches de budget, en francs (XAF et XOF). Le palier bas est exclu de la 1re tranche, le haut est exclu de la 3e. */
export const EXPLORER_BUDGET_PALIER_BAS = 25_000
export const EXPLORER_BUDGET_PALIER_HAUT = 100_000
/** Tranches de budget : moins de 25 000, de 25 000 à 100 000 (inclus), plus de 100 000. */
export const EXPLORER_TRANCHES = ['moins-25000', '25000-100000', 'plus-100000'] as const
export type ExplorerTranche = (typeof EXPLORER_TRANCHES)[number]
/** Seules ces devises entrent dans une tranche (1 XAF = 1 XOF) : le prix est alors en francs. */
export const EXPLORER_DEVISES_BUDGET = ['XAF', 'XOF'] as const
/** Longueur de la recherche, après rognage. */
export const EXPLORER_RECHERCHE_MIN = 2
export const EXPLORER_RECHERCHE_MAX = 80
/** Valeur de `lieu` qui retire le lieu reconnu dans la saisie (« plombier Abidjan » cherché partout). */
export const EXPLORER_LIEU_PARTOUT = 'partout'
/** Personne dans le lieu demandé : nombre maximal de vitrines proposées ailleurs. */
export const EXPLORER_AILLEURS_MAX = 6
/** Nombre maximal de catégories proposées en tête des résultats d'une recherche. */
export const EXPLORER_RECHERCHE_CATEGORIES_MAX = 5
/** Limite de requêtes publiques à l'API (par minute et par adresse IP). */
export const EXPLORER_LIMITE_PAR_MINUTE = 60
/** Limite des pages HTML de liste qui portent une chaîne de requête (par minute et par adresse IP), comptée à part de celle de l'API. */
export const EXPLORER_LIMITE_PAGES_PAR_MINUTE = 60
/** Studio : nombre maximal de métiers proposés par la recherche « Métier dans Explorer ». */
export const EXPLORER_METIERS_MAX = 10
/** Studio : recherches de métiers par utilisateur et par minute (la saisie se fait au fil de la frappe, avec temporisation côté client). */
export const EXPLORER_METIERS_LIMITE_PAR_MINUTE = 60
export const EXPLORER_METIERS_FENETRE_SECONDES = 60
/** Studio : changements de l'interrupteur « Apparaître dans Explorer » par utilisateur et par fenêtre (évite de remonter en tête des nouveautés). */
export const EXPLORER_INTERRUPTEUR_LIMITE = 10
export const EXPLORER_INTERRUPTEUR_FENETRE_SECONDES = 3600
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

/**
 * Ce qui manque à une vitrine pour apparaître dans Explorer. Le métier rattaché à la liste d'Explorer n'en fait PAS partie : il ne sert
 * qu'à figurer aussi dans les pages par catégorie (une vitrine sans rattachement apparaît quand même partout ailleurs).
 */
export const EXPLORER_MANQUES = ['publication', 'photo', 'nom', 'lieu', 'accroche', 'service'] as const
export type ManqueExplorer = (typeof EXPLORER_MANQUES)[number]

/** Données minimales d'une vitrine pour décider de son éligibilité. */
export interface SourceExplorable {
  /** Publiée, non bloquée par l'administration, propriétaire non suspendu (`sqlVitrinePublique`). */
  publique: boolean
  photo: boolean
  prenom: string | null
  nom: string | null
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
  if (!renseigne(source.ville) || !source.paysOuvert) manques.push('lieu')
  if (!renseigne(source.accroche)) manques.push('accroche')
  if (source.servicesActifs < 1) manques.push('service')
  return { eligible: manques.length === 0, manques }
}

/** État de la vitrine dans Explorer, tel que le studio l'affiche au professionnel. */
export type EtatStudioExplorer = 'exclue' | 'visible' | 'prevue' | 'en_attente' | 'retiree'

/**
 * État affiché, lu sur les seuls champs de `StudioExplorerDTO` (ordre de décision) :
 * exclue (la modération l'emporte sur tout) > visible > prévue (interrupteur à « oui » et apparition datée dans le futur) >
 * en attente (interrupteur à « oui » mais pas visible : voir `manques`) > retirée (interrupteur à « non »).
 */
export function etatStudioExplorer(
  dto: Pick<StudioExplorerDTO, 'interrupteur' | 'visible' | 'ouvertLe' | 'exclusion'>,
  maintenant: Date = new Date(),
): EtatStudioExplorer {
  if (dto.exclusion !== null) return 'exclue'
  if (dto.visible) return 'visible'
  if (!dto.interrupteur) return 'retiree'
  if (dto.ouvertLe !== null && new Date(dto.ouvertLe).getTime() > maintenant.getTime()) return 'prevue'
  return 'en_attente'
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

export const EXPLORER_CHEMIN_PROFESSIONNELS = `${EXPLORER_CHEMIN}/professionnels`
export const EXPLORER_CHEMIN_SERVICES = `${EXPLORER_CHEMIN}/services`
export const EXPLORER_CHEMIN_REALISATIONS = `${EXPLORER_CHEMIN}/realisations`
