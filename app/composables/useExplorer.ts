import type {
  AccueilExplorerDTO, CarteRealisationExplorerDTO, CarteServiceExplorerDTO, CarteVitrineDTO, EnfantExplorerDTO, FicheProfessionnelExplorerDTO, LieuExplorerDTO,
  PageListeDTO, PageProfessionnelsExplorerDTO, PageServicesExplorerDTO, RechercheDTO,
} from '#shared/dto/explorer'
import { EXPLORER_PAGES_MAX, EXPLORER_PAR_PAGE, EXPLORER_RECHERCHE_MAX, EXPLORER_RECHERCHE_MIN, EXPLORER_SLUG_FORMAT, EXPLORER_SLUG_LONGUEUR_MAX } from '#shared/explorer'
import { partager, rassemblerPages } from '../utils/explorer-rassembler'
import { choixServices, filtrerServices } from '../utils/explorer-services'
import type { ChoixServices, FiltresServices } from '../utils/explorer-services'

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

/** Tous les services (page sans filtre) : 404 ou 422 = page d'erreur 404. */
export async function useExplorerServices(page: number): Promise<Ref<PageServicesExplorerDTO>> {
  const { data, error } = await useAsyncData(`explorer-services-${page}`, () => $fetch<PageServicesExplorerDTO>('/api/explorer/services', { query: { tri: TRI_SERVICES, page } }))
  if (error.value || !data.value) throw erreurDePage(error.value ?? { statusCode: HTTP_NOT_FOUND })
  return computed(() => data.value!) as Ref<PageServicesExplorerDTO>
}

export function chargerPageServices(numero: number, signal?: AbortSignal): Promise<PageServicesExplorerDTO> {
  return $fetch<PageServicesExplorerDTO>('/api/explorer/services', { query: { tri: TRI_SERVICES, page: numero }, signal })
}

export interface PageServicesFiltree {
  services: CarteServiceExplorerDTO[]
  total: number
  page: number
  pages: number
  choix: ChoixServices
}

/**
 * Services filtrés par domaine, lieu ou budget. L'API ne connaît que la tranche de budget : on lit toutes ses pages (EXPLORER_PAGES_MAX au plus, soit
 * 480 services), puis on filtre et on pagine ici. À remplacer par des paramètres d'API avant que le catalogue n'atteigne cette taille.
 */
export async function chargerServicesFiltres(filtres: FiltresServices, numero: number): Promise<PageServicesFiltree> {
  const tous = await partager('services', dureePartage(), () => rassemblerPages(async (page) => {
    const lue = await $fetch<PageServicesExplorerDTO>('/api/explorer/services', { query: { tri: TRI_SERVICES, page } })
    return { items: lue.services, pages: lue.pages }
  }))
  const retenus = filtrerServices(tous, filtres)
  const debut = (numero - 1) * EXPLORER_PAR_PAGE
  return {
    services: retenus.slice(debut, debut + EXPLORER_PAR_PAGE),
    total: retenus.length,
    page: numero,
    pages: Math.max(1, Math.ceil(retenus.length / EXPLORER_PAR_PAGE)),
    choix: choixServices(tous, filtres),
  }
}

export async function useExplorerServicesFiltres(filtres: FiltresServices, page: number): Promise<Ref<PageServicesFiltree>> {
  const cle = `explorer-services-filtres-${filtres.domaine ?? ''}-${filtres.lieu ?? ''}-${filtres.tranche ?? ''}-${page}`
  const { data, error } = await useAsyncData(cle, () => chargerServicesFiltres(filtres, page))
  if (error.value || !data.value) throw erreurDePage(error.value ?? { statusCode: HTTP_NOT_FOUND })
  return computed(() => data.value!) as Ref<PageServicesFiltree>
}

const REALISATIONS_PAGE_MAX = 7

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

/**
 * Réalisations des vitrines d'une page de catégorie ou de ville, une par personne d'abord. `PageListeDTO` ne les donne pas : on les prend dans les fiches
 * des professionnels. `par-ville` : une seule par ville (page d'un pays). Une erreur laisse la rubrique absente, jamais la page.
 */
export function useExplorerRealisationsDe(cle: string, vitrines: readonly CarteVitrineDTO[], choix: 'premieres' | 'par-ville' = 'premieres') {
  const voulues = new Set(vitrines.map((vitrine) => vitrine.username))
  return useAsyncData<CarteRealisationExplorerDTO[]>(`explorer-realisations-${cle}`, async () => {
    if (voulues.size === 0) return []
    const fiches = await partager<FicheProfessionnelExplorerDTO[]>('fiches', dureePartage(), () => rassemblerPages(async (page) => {
      const lue = await $fetch<PageProfessionnelsExplorerDTO>('/api/explorer/professionnels', { query: { tri: 'nom', page } })
      return { items: lue.vitrines, pages: lue.pages }
    }))
    const retenues = fiches.filter((fiche) => voulues.has(fiche.username))
    const rangs = Math.max(0, ...retenues.map((fiche) => fiche.realisations.length))
    const toutes = Array.from({ length: rangs }, (_, rang) => retenues.flatMap(({ username, nomAffiche, metier, ville, realisations }) => {
      const realisation = realisations[rang]
      return realisation ? [{ ...realisation, vitrine: { username, nomAffiche, metier, ville } }] : []
    })).flat()
    if (choix === 'premieres') return toutes.slice(0, REALISATIONS_PAGE_MAX)
    const villes = new Set<string | null>()
    return toutes.filter(({ vitrine }) => !villes.has(vitrine.ville) && villes.add(vitrine.ville))
  }, { default: () => [] })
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
