import type { AccueilExplorerDTO, PageListeDTO, PageProfessionnelsExplorerDTO, PageServicesExplorerDTO, RechercheDTO } from '#shared/dto/explorer'
import { EXPLORER_PAGES_MAX, EXPLORER_TRANCHES, EXPLORER_RECHERCHE_MAX, EXPLORER_RECHERCHE_MIN, EXPLORER_SLUG_FORMAT, EXPLORER_SLUG_LONGUEUR_MAX } from '#shared/explorer'

// Explorer v1 : lecture seule, rendu serveur. Aucune logique métier : l'API décide de ce qui existe (404 si inconnu
// ou vide) ; ici on ne fait que charger, convertir les erreurs en erreur de page, et lire les paramètres d'adresse.

const HTTP_NOT_FOUND = 404
const HTTP_UNPROCESSABLE = 422
const HTTP_SERVER_ERROR = 500
const PAGE_PREMIERE = 1
/** Services : du moins cher au plus cher, ce qui range les tranches de budget dans l'ordre. */
const TRI_SERVICES = 'prix-asc'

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
  const { data, error, refresh } = await useAsyncData('explorer-accueil', () => $fetch<AccueilExplorerDTO>('/api/explorer/accueil'))
  return { accueil: data, erreur: computed(() => error.value !== undefined && error.value !== null), refresh }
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
  page: number
}

/**
 * Recherche : aucune requête sous 2 caractères. 404 (aucun résultat) = liste vide ; une autre erreur est montrée sur la
 * page (état « erreur »), sans casser le rendu.
 */
export async function useExplorerRecherche(filtres: FiltresRecherche) {
  const actif = termeAssezLong(filtres.q)
  const { data, error, refresh } = await useAsyncData(
    `explorer-recherche-${filtres.q}-${filtres.categorie ?? ''}-${filtres.pays ?? ''}-${filtres.ville ?? ''}-${filtres.page}`,
    async () => {
      if (!actif) return null
      return $fetch<RechercheDTO>('/api/explorer/recherche', { query: filtres })
    },
  )
  const code = error.value ? statusCodeOf(error.value) : null
  const vide = code === HTTP_NOT_FOUND || code === HTTP_UNPROCESSABLE
  return {
    resultats: computed<RechercheDTO | null>(() => data.value ?? null),
    actif,
    vide,
    erreur: code !== null && !vide,
    refresh,
  }
}

/** Page de liste (catégorie, pays, ville) : page `numero` seulement, pour le défilement infini (erreur propagée à l'appelant). */
export function chargerPageListe(url: string, numero: number, signal?: AbortSignal): Promise<PageListeDTO> {
  return $fetch<PageListeDTO>(url, { query: { page: numero }, signal })
}

/** Professionnels, triés par `tri` : 404 ou 422 de l'API = page d'erreur 404. */
export async function useExplorerProfessionnels(tri: string, page: number): Promise<Ref<PageProfessionnelsExplorerDTO>> {
  const { data, error } = await useAsyncData(`explorer-professionnels-${tri}-${page}`, () => $fetch<PageProfessionnelsExplorerDTO>('/api/explorer/professionnels', { query: { tri, page } }))
  if (error.value || !data.value) throw erreurDePage(error.value ?? { statusCode: HTTP_NOT_FOUND })
  return computed(() => data.value!) as Ref<PageProfessionnelsExplorerDTO>
}

export function chargerPageProfessionnels(tri: string, numero: number, signal?: AbortSignal): Promise<PageProfessionnelsExplorerDTO> {
  return $fetch<PageProfessionnelsExplorerDTO>('/api/explorer/professionnels', { query: { tri, page: numero }, signal })
}

/** Services : 404 ou 422 = page d'erreur 404. `tranche` absente = toutes. */
export async function useExplorerServices(tranche: string | undefined, page: number): Promise<Ref<PageServicesExplorerDTO>> {
  const { data, error } = await useAsyncData(`explorer-services-${tranche ?? 'toutes'}-${page}`, () => $fetch<PageServicesExplorerDTO>('/api/explorer/services', { query: { tranche, tri: TRI_SERVICES, page } }))
  if (error.value || !data.value) throw erreurDePage(error.value ?? { statusCode: HTTP_NOT_FOUND })
  return computed(() => data.value!) as Ref<PageServicesExplorerDTO>
}

export function chargerPageServices(tranche: string | undefined, numero: number, signal?: AbortSignal): Promise<PageServicesExplorerDTO> {
  return $fetch<PageServicesExplorerDTO>('/api/explorer/services', { query: { tranche, tri: TRI_SERVICES, page: numero }, signal })
}

/** Services de l'accueil (« Pour quel budget ? ») : quelques services par tranche ; un échec ou une liste vide masque la rubrique. */
export async function useExplorerServicesAccueil() {
  const { data } = await useAsyncData('explorer-services-accueil', async () => {
    try {
      const pages = await Promise.all(EXPLORER_TRANCHES.map((tranche) => $fetch<PageServicesExplorerDTO>('/api/explorer/services', { query: { tranche, tri: TRI_SERVICES, page: 1 } })))
      return EXPLORER_TRANCHES.map((tranche, index) => ({ tranche, page: pages[index]! }))
    } catch {
      return null
    }
  })
  return computed(() => data.value ?? null)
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
