// Explorer, page Services : filtres (domaine, lieu, budget), nombres de chaque choix et composition de la page. Fonctions pures, sans Vue.
import type { CarteServiceExplorerDTO, RayonServicesExplorerDTO } from '#shared/dto/explorer'
import { TRANCHES_BUDGET, trancheDuService } from './explorer-budget'
import type { CleTranche } from './explorer-budget'
import { hrefPageExplorer } from './explorer-liste'
import { CHEMIN_SERVICES } from './explorer-nav'
import { localisationPays } from './explorer-seo'

export interface FiltresServices {
  tranche?: CleTranche
  domaine?: string
  /** `cm` (pays) ou `cm-douala` (ville) : une seule valeur, donc un seul choix à faire. */
  lieu?: string
}

export interface ChoixFiltre {
  valeur: string
  libelle: string
  /** `null` : nombre inconnu (jamais affiché ni utilisé pour désactiver). */
  nombre: number | null
}

export interface ChoixLieu extends ChoixFiltre {
  /** Vrai pour une ville (rangée sous son pays). */
  ville: boolean
}

export interface ChoixServices {
  domaines: ChoixFiltre[]
  lieux: ChoixLieu[]
  tranches: Array<ChoixFiltre & { valeur: CleTranche }>
}

const LONGUEUR_CODE_PAYS = 2

export function valeurLieu(pays: string, ville?: string | null): string {
  return ville ? `${pays.toLowerCase()}-${ville}` : pays.toLowerCase()
}

export function estFiltre(filtres: FiltresServices): boolean {
  return filtres.domaine !== undefined || filtres.lieu !== undefined || filtres.tranche !== undefined
}

export function hrefServicesFiltres(filtres: FiltresServices, page = 1): string {
  return hrefPageExplorer(CHEMIN_SERVICES, { domaine: filtres.domaine, lieu: filtres.lieu, tranche: filtres.tranche }, page)
}

function estAuLieu(service: CarteServiceExplorerDTO, lieu: string): boolean {
  const pays = service.vitrine.pays
  if (pays === undefined) return false
  return lieu.length === LONGUEUR_CODE_PAYS ? pays.toLowerCase() === lieu : service.vitrine.villeSlug != null && valeurLieu(pays, service.vitrine.villeSlug) === lieu
}

export function filtrerServices(services: readonly CarteServiceExplorerDTO[], filtres: FiltresServices): CarteServiceExplorerDTO[] {
  return services.filter((service) =>
    (filtres.domaine === undefined || service.domaine?.slug === filtres.domaine)
    && (filtres.lieu === undefined || estAuLieu(service, filtres.lieu))
    && (filtres.tranche === undefined || trancheDuService(service) === filtres.tranche))
}

/** Libellé d'un pays seul (« Cameroun ») à partir de sa formule de lieu ; le code si le pays n'est pas dans la liste. */
function libellePays(code: string): string {
  return localisationPays(code)?.replace(/^\S+ /, '') ?? code.toUpperCase()
}

function compter(valeurs: Iterable<string>): Map<string, number> {
  const nombres = new Map<string, number>()
  for (const valeur of valeurs) nombres.set(valeur, (nombres.get(valeur) ?? 0) + 1)
  return nombres
}

/**
 * Choix possibles de chaque filtre, avec le nombre de services qu'on obtiendrait en gardant les AUTRES filtres : un choix à 0 est une
 * impasse (l'interface le désactive).
 */
export function choixServices(services: readonly CarteServiceExplorerDTO[], filtres: FiltresServices): ChoixServices {
  const sansDomaine = compter(filtrerServices(services, { ...filtres, domaine: undefined }).flatMap((s) => (s.domaine ? [s.domaine.slug] : [])))
  const horsLieu = filtrerServices(services, { ...filtres, lieu: undefined })
  const parLieu = compter(horsLieu.flatMap(({ vitrine }) => (vitrine.pays === undefined
    ? []
    : [valeurLieu(vitrine.pays), ...(vitrine.villeSlug ? [valeurLieu(vitrine.pays, vitrine.villeSlug)] : [])])))
  const parTranche = compter(filtrerServices(services, { ...filtres, tranche: undefined }).flatMap((s) => trancheDuService(s) ?? []))

  const domaines = new Map<string, string>()
  const pays = new Map<string, Map<string, string>>()
  for (const { domaine, vitrine } of services) {
    if (domaine) domaines.set(domaine.slug, domaine.libelle)
    if (vitrine.pays === undefined) continue
    const villes = pays.get(vitrine.pays) ?? new Map<string, string>()
    if (vitrine.villeSlug) villes.set(vitrine.villeSlug, vitrine.ville ?? vitrine.villeSlug)
    pays.set(vitrine.pays, villes)
  }
  const parLibelle = (a: [string, string], b: [string, string]): number => a[1].localeCompare(b[1], 'fr')
  return {
    domaines: [...domaines].sort(parLibelle).map(([valeur, libelle]) => ({ valeur, libelle, nombre: sansDomaine.get(valeur) ?? 0 })),
    lieux: [...pays].map(([code, villes]) => ({ code, libelle: libellePays(code), villes })).sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr')).flatMap(({ code, libelle, villes }) => [
      { valeur: valeurLieu(code), libelle, nombre: parLieu.get(valeurLieu(code)) ?? 0, ville: false },
      ...[...villes].sort(parLibelle).map(([slug, nom]) => ({ valeur: valeurLieu(code, slug), libelle: nom, nombre: parLieu.get(valeurLieu(code, slug)) ?? 0, ville: true })),
    ]),
    tranches: TRANCHES_BUDGET.map(({ cle, titre }) => ({ valeur: cle, libelle: titre, nombre: parTranche.get(cle) ?? 0 })),
  }
}

/** « à Douala », « au Cameroun » ; `null` si le lieu n'est pas dans les choix. */
export function formuleLieu(choix: readonly ChoixLieu[], lieu: string | undefined): string | null {
  if (lieu === undefined) return null
  const trouve = choix.find((c) => c.valeur === lieu)
  if (!trouve) return null
  return trouve.ville ? `à ${trouve.libelle}` : (localisationPays(lieu) ?? trouve.libelle)
}

/** Titre d'une page filtrée : « Santé à Douala », « Les services au Cameroun », « Mode et couture ». */
export function titreServicesFiltres(filtres: FiltresServices, choix: Pick<ChoixServices, 'domaines' | 'lieux'>): string {
  const domaine = choix.domaines.find((c) => c.valeur === filtres.domaine)?.libelle ?? 'Les services'
  const lieu = formuleLieu(choix.lieux, filtres.lieu)
  return lieu === null ? domaine : `${domaine} ${lieu}`
}

/** Trois mises en page de rayon qui alternent ; la première revient en miroir une fois sur deux. */
export const FORMES_RAYON = ['diptyque', 'pellicule', 'affiche', 'diptyque-inverse', 'pellicule'] as const
export type FormeRayon = (typeof FORMES_RAYON)[number]

export function formeRayon(index: number): FormeRayon {
  return FORMES_RAYON[index % FORMES_RAYON.length] ?? FORMES_RAYON[0]
}

export interface CouvertureServices {
  /** Service du jour, retiré de son rayon (jamais montré deux fois dans la couverture) ; `null` si aucun n'est illustré. */
  une: CarteServiceExplorerDTO | null
  rayons: RayonServicesExplorerDTO[]
}

const MS_PAR_JOUR = 86_400_000

/** Service « à la une » : le premier service illustré du rayon du jour (rotation, aucun classement). */
export function composerCouverture(rayons: readonly RayonServicesExplorerDTO[], jour: Date): CouvertureServices {
  const candidats = rayons.filter((rayon) => rayon.services[0]?.image != null)
  const choisi = candidats[Math.floor(jour.getTime() / MS_PAR_JOUR) % Math.max(1, candidats.length)]
  const une = choisi?.services[0] ?? null
  return {
    une,
    rayons: rayons
      .map((rayon) => (rayon === choisi ? { ...rayon, services: rayon.services.slice(1) } : { ...rayon }))
      .filter((rayon) => rayon.services.length > 0),
  }
}
