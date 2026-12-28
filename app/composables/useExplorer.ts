import type {
  AccueilExplorerDTO, CarteVitrineDTO, EnfantExplorerDTO, LieuExplorerDTO, PageListeDTO, PageServicesExplorerDTO, RechercheDTO,
} from '#shared/dto/explorer'
import type { EXPLORER_LIEU_PARTOUT} from '#shared/explorer';
import { EXPLORER_PAGES_MAX, EXPLORER_RECHERCHE_MAX, EXPLORER_RECHERCHE_MIN, EXPLORER_SLUG_FORMAT, EXPLORER_SLUG_LONGUEUR_MAX } from '#shared/explorer'
import { illustrationsDomaines } from '../utils/explorer-accueil'
import type { IllustrationDomaine } from '../utils/explorer-accueil'
import { paramsLieu } from '../utils/explorer-filtres'
import type { FiltresListeExplorer } from '../utils/explorer-filtres'
import { partager } from '../utils/explorer-rassembler'
import type { FiltresServices } from '../utils/explorer-services'

// Explorer v1 : lecture seule, rendu serveur. Aucune logique métier : l'API décide de ce qui existe (404 si inconnu ;
// un domaine ou un lieu sans vitrine existe : 200 et liste vide) ; ici on ne fait que charger, convertir les erreurs en erreur de page, et lire les paramètres d'adresse.

const HTTP_NOT_FOUND = 404
const HTTP_UNPROCESSABLE = 422
const HTTP_SERVER_ERROR = 500
const PAGE_PREMIERE = 1
/** Services : du moins cher au plus cher, ce qui range les tranches de budget dans l'ordre. */
const TRI_SERVICES = 'prix-asc'
/** Lectures partagées : quelques secondes côté serveur (moins que le `max-age` de l'API), quelques minutes dans un onglet (limite de 60 requêtes par minute). */
const PARTAGE_SERVEUR_MS = 5_000
const PARTAGE_NAVIGATEUR_MS = 300_000
const dureePartage = (): number => (import.meta.server ? PARTAGE_SERVEUR_MS : PARTAGE_NAVIGATEUR_MS)

function statusCodeOf(err: unknown): number {
  if (typeof err === 'object' && err !== null && 'statusCode' in err) {
    const { statusCode } = err
    if (typeof statusCode === 'number') return statusCode
  }
  return HTTP_SERVER_ERROR
}

/** Une page d'Explorer inconnue, vide ou mal demandée (422) est une 404 ; le reste est un incident (500). */
function erreurDePage(err: unknown): Error {
  const code = statusCodeOf(err)
  const introuvable = code === HTTP_NOT_FOUND || code === HTTP_UNPROCESSABLE
  return createError({
    statusCode: introuvable ? HTTP_NOT_FOUND : HTTP_SERVER_ERROR,
    statusMessage: introuvable ? 'Not Found' : 'Server Error',
    fatal: true,
  })
}

function premier(valeur: unknown): string | undefined {
  const brut = Array.isArray(valeur) ? valeur[0] : valeur
  return typeof brut === 'string' ? brut : undefined
}

/** `?page=` : entier de 1 à `EXPLORER_PAGES_MAX`. Une valeur absente vaut 1 ; une valeur invalide renvoie `null` (404). */
export function pageDepuisQuery(valeur: unknown): number | null {
  const brut = premier(valeur)
  if (brut === undefined || brut === '') return PAGE_PREMIERE
  if (!/^\d+$/.test(brut)) return null
  const page = Number(brut)
  return page >= PAGE_PREMIERE && page <= EXPLORER_PAGES_MAX ? page : null
}

// Nom propre à Explorer : `termeRecherche` existe déjà dans app/utils/admin-a2.ts (auto-import Nuxt : le doublon serait ignoré).
export function termeRechercheExplorer(valeur: unknown): string {
  return (premier(valeur) ?? '').trim().slice(0, EXPLORER_RECHERCHE_MAX)
}

/** Filtre d'adresse (catégorie, pays, ville) : un slug valide, sinon ignoré (jamais transmis tel quel à l'API). */
export function filtreSlug(valeur: unknown): string | undefined {
  const brut = premier(valeur)?.trim().toLowerCase()
  return brut !== undefined && brut.length <= EXPLORER_SLUG_LONGUEUR_MAX && EXPLORER_SLUG_FORMAT.test(brut) ? brut : undefined
}

export function termeAssezLong(terme: string): boolean {
  return terme.length >= EXPLORER_RECHERCHE_MIN
}

/** Accueil : une erreur ne casse pas la page (le champ de recherche reste utilisable), les rubriques sont simplement absentes. */
export async function useExplorerAccueil() {
  const { data, error, refresh } = await useAsyncData('explorer-accueil', () => partager('accueil', dureePartage(), () => $fetch<AccueilExplorerDTO>('/api/explorer/accueil')))
  return { accueil: data, erreur: computed(() => error.value !== undefined && error.value !== null), refresh }
}

export interface ReperesExplorer {
  lieux: LieuExplorerDTO[]
  domaines: EnfantExplorerDTO[]
  /** Quelques vitrines récentes, à montrer quand une page n'a rien à offrir. */
  vitrines: CarteVitrineDTO[]
}

/**
 * Lieux et domaines ouverts, pour le pied de page, les pages voisines et les libellés de filtres : lus une fois par visite. Non bloquant (`await`
 * facultatif) : le rendu serveur attend la réponse, et une erreur laisse simplement ces liens absents.
 */
export function useExplorerReperes() {
  return useAsyncData<ReperesExplorer>('explorer-reperes', async () => {
    const { lieux, domaines, nouveautes } = await partager('accueil', dureePartage(), () => $fetch<AccueilExplorerDTO>('/api/explorer/accueil'))
    return { lieux, domaines, vitrines: nouveautes }
  }, {
    default: () => ({ lieux: [], domaines: [], vitrines: [] }),
    getCachedData: (cle, nuxtApp) => nuxtApp.payload.data[cle],
  })
}

/** Page de liste (catégorie, pays, ville) : 404 de l'API = page d'erreur 404 de l'application. */
export async function useExplorerListe(cle: string, url: string, page: number): Promise<Ref<PageListeDTO>> {
  const { data, error } = await useAsyncData(`${cle}-${page}`, () => $fetch<PageListeDTO>(url, { query: { page } }))
  if (error.value || !data.value) throw erreurDePage(error.value ?? { statusCode: HTTP_NOT_FOUND })
  return computed(() => data.value!) as Ref<PageListeDTO>
}

export interface FiltresRecherche {
  q: string
  categorie?: string
  pays?: string
  ville?: string
  /** « partout » : ne pas filtrer sur le lieu écrit dans la saisie. */
  lieu?: typeof EXPLORER_LIEU_PARTOUT
  page: number
}

/**
 * Recherche : aucune requête sous 2 caractères. Une page au-delà de la dernière répond 200 et une liste vide : c'est une 404, comme pour les autres listes.
 * Un échec est montré dans la page (état « erreur »), avec un nouvel essai.
 */
export async function useExplorerRecherche(filtres: FiltresRecherche) {
  const actif = termeAssezLong(filtres.q)
  const { data, error, status, refresh } = await useAsyncData(
    `explorer-recherche-${JSON.stringify(filtres)}`,
    async () => (actif ? chargerPageRecherche(filtres, filtres.page) : null),
  )
  if (data.value && filtres.page > data.value.pages) throw erreurDePage({ statusCode: HTTP_NOT_FOUND })
  /** Saisie refusée par l'API (422) : rien à montrer, mais pas un incident. */
  const refusee = computed(() => error.value !== undefined && error.value !== null && [HTTP_NOT_FOUND, HTTP_UNPROCESSABLE].includes(statusCodeOf(error.value)))
  return {
    resultats: computed<RechercheDTO | null>(() => data.value ?? null),
    actif,
    erreur: computed(() => error.value !== undefined && error.value !== null && !refusee.value),
    enCours: computed(() => status.value === 'pending'),
    refresh,
  }
}

/** Page de liste (catégorie, pays, ville) : page `numero` seulement, pour le défilement infini (erreur propagée à l'appelant). */
export function chargerPageListe(url: string, numero: number, signal?: AbortSignal): Promise<PageListeDTO> {
  return $fetch<PageListeDTO>(url, { query: { page: numero }, signal })
}

/** Adresse et paramètres d'une liste filtrable (services, professionnels, réalisations). */
export interface DemandeListe {
  chemin: string
  query: Record<string, string | undefined>
}

function demande(chemin: string, filtres: FiltresListeExplorer, autres: Record<string, string | undefined> = {}): DemandeListe {
  return { chemin: `/api/explorer/${chemin}`, query: { ...autres, domaine: filtres.domaine, ...(paramsLieu(filtres.lieu) ?? {}) } }
}

/** Services, du moins cher au plus cher. */
export function demandeServices(filtres: FiltresServices): DemandeListe {
  return demande('services', filtres, { tri: TRI_SERVICES, tranche: filtres.tranche })
}

/** Professionnels, dans l'ordre de la vue choisie ; `q` : une partie du nom ou du métier (jamais envoyée vide). */
export function demandeProfessionnels(filtres: FiltresListeExplorer & { q?: string }, tri: string): DemandeListe {
  return demande('professionnels', filtres, { tri, q: filtres.q })
}

export function demandeRealisations(filtres: FiltresListeExplorer): DemandeListe {
  return demande('realisations', filtres)
}

interface PageDeListe {
  page: number
  pages: number
  total: number
}

/** Page `numero` d'une liste, pour le défilement infini (erreur propagée à l'appelant). */
export function chargerPageDeListe<T extends PageDeListe>({ chemin, query }: DemandeListe, numero: number, signal?: AbortSignal): Promise<T> {
  // Type de retour donné explicitement : l'inférence de Nitro sur une adresse variable est trop profonde.
  return $fetch<unknown>(chemin, { query: { ...query, page: numero }, signal }) as Promise<T>
}

/**
 * Page d'une liste filtrable, rendue par le serveur. Une adresse inconnue ou une page au-delà de la dernière est une 404 ; tout autre échec (limite de
 * requêtes atteinte, incident) se montre DANS la page, avec un nouvel essai (ExplorerErreurListe) : le reste de la page reste utilisable.
 */
export async function useExplorerListeFiltrable<T extends PageDeListe>(liste: DemandeListe, page: number) {
  const cle = `explorer-${liste.chemin}-${JSON.stringify(liste.query)}-${page}`
  const { data, error, status, refresh } = await useAsyncData(cle, () => chargerPageDeListe<T>(liste, page))
  const code = error.value ? statusCodeOf(error.value) : null
  if (code === HTTP_NOT_FOUND || code === HTTP_UNPROCESSABLE) throw erreurDePage(error.value)
  // Les professionnels répondent 200 et une liste vide au-delà de la dernière page : même règle que les autres listes.
  if (data.value && page > data.value.pages) throw erreurDePage({ statusCode: HTTP_NOT_FOUND })
  return {
    donnees: computed(() => (data.value ?? null) as T | null),
    erreur: computed(() => error.value !== undefined && error.value !== null),
    enCours: computed(() => status.value === 'pending'),
    reessayer: () => refresh(),
  }
}

/** Photo et métiers de chaque domaine, tirés des services. Seul ce résumé part dans la page, jamais la réponse entière des services. */
export function useExplorerIllustrationsDomaines() {
  return useAsyncData<Record<string, IllustrationDomaine>>('explorer-domaines-illustrations', async () => {
    const { rayons } = await chargerPageDeListe<PageServicesExplorerDTO>(demandeServices({}), PAGE_PREMIERE)
    return illustrationsDomaines(rayons ?? [])
  }, { default: () => ({}) })
}

/** Voisins d'une catégorie : les autres enfants de son parent, ou les autres domaines. Une erreur laisse la rubrique absente. */
export async function useExplorerVoisins(slug: string, fil: PageListeDTO['fil']): Promise<Ref<EnfantExplorerDTO[]>> {
  const parent = fil.at(-1)?.slug
  if (parent === undefined || parent === slug) {
    const { data } = await useExplorerReperes()
    return computed(() => data.value.domaines.filter((domaine) => domaine.slug !== slug))
  }
  const { data } = await useAsyncData(`explorer-voisins-${slug}`, async () => {
    const { enfants } = await $fetch<PageListeDTO>(`/api/explorer/categories/${encodeURIComponent(parent)}`)
    return enfants.filter((enfant) => enfant.slug !== slug)
  }, { default: (): EnfantExplorerDTO[] => [] })
  return data
}

/** Recherche : page `numero` seulement (défilement infini). */
export function chargerPageRecherche(filtres: Omit<FiltresRecherche, 'page'>, numero: number, signal?: AbortSignal): Promise<RechercheDTO> {
  return $fetch<RechercheDTO>('/api/explorer/recherche', { query: { ...filtres, page: numero }, signal })
}

/** Défilement infini d'une page de liste (catégorie, pays, ville) : la page rendue par le serveur, puis les suivantes. */
export function useDefilementPageListe(url: string, donnees: Ref<PageListeDTO>) {
  return useDefilementInfini({
    initial: { items: donnees.value.vitrines, page: donnees.value.page, pages: donnees.value.pages, total: donnees.value.total },
    cle: (vitrine) => vitrine.username,
    charger: async (numero, signal) => {
      const suite = await chargerPageListe(url, numero, signal)
      return { items: suite.vitrines, page: suite.page, pages: suite.pages, total: suite.total }
    },
  })
}
