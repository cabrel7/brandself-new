// Accueil d'Explorer (hub), page des domaines et pages de lieu ou de catégorie : liens, libellés et formes dérivés des données de l'API.
// Fonctions pures, sans Vue.
import { ACCUEIL_RANGEE_MIN } from '#shared/dto/explorer'
import type {
  BesoinExplorerDTO, CarteServiceExplorerDTO, CarteVitrineDTO, ElementFilDTO, EnfantExplorerDTO, LieuExplorerDTO, MiniServiceExplorerDTO, RayonServicesExplorerDTO,
  SelectionExplorerDTO,
} from '#shared/dto/explorer'
import type { MediaDTO } from '#shared/dto/media'
import { EXPLORER_CHEMIN, cheminCategorie, cheminLieu, normaliserTerme } from '#shared/explorer'
import { EXPLORER_BESOINS, EXPLORER_BESOINS_DOSSIER_VISUELS } from '#shared/explorer-besoins'
import { libelleSansPrix, prixAffiche } from './explorer-budget'

const MS_PAR_JOUR = 86_400_000

/** Dimensions déclarées des tuiles de besoin (ratio 3:4 ; le fichier est recadré par `object-cover`). */
export const TUILE_BESOIN = { largeur: 640, hauteur: 853 } as const

/** Une tuile mène au domaine principal du besoin ; sans domaine, à une recherche sur son libellé. */
export function hrefBesoin(besoin: Pick<BesoinExplorerDTO, 'domaineSlug' | 'libelle'>): string {
  return besoin.domaineSlug === null ? hrefRechercheTerme(besoin.libelle) : cheminCategorie(besoin.domaineSlug)
}

export function urlVisuelBesoin(visuel: string): string {
  return `${EXPLORER_BESOINS_DOSSIER_VISUELS}/${visuel}.webp`
}

/** Une sélection mène à la page de son premier métier (les autres métiers sont des liens à part). */
export function hrefSelection(selection: Pick<SelectionExplorerDTO, 'metiers' | 'titre'>): string {
  const premier = selection.metiers[0]
  return premier ? cheminCategorie(premier.slug) : hrefRechercheTerme(selection.titre)
}

/** Prix en une ligne de texte : « dès 45 000 XAF », « Gratuit », « Sur devis ». */
export function libellePrix(service: Pick<MiniServiceExplorerDTO | CarteServiceExplorerDTO, 'tarif' | 'prixMontant' | 'prixDevise'>): string {
  const prix = prixAffiche(service)
  if (prix === null) return libelleSansPrix(service.tarif)
  return `dès ${prix.nombre}${prix.devise ? ` ${prix.devise}` : ''}`
}

/** Adresse d'exemple montrée dans la bande d'appel aux professionnels. */
export const CHEMIN_EXEMPLE_VITRINE = 'votre-nom'

/** Recherche d'un terme (besoin sans domaine, sélection sans métier) : la recherche a un état vide soigné. */
export function hrefRechercheTerme(terme: string): string {
  return `${EXPLORER_CHEMIN}/recherche?${new URLSearchParams({ q: terme }).toString()}`
}

/** Une sélection est un parcours à plusieurs métiers : une seule ne fait pas une rangée. */
export const SELECTIONS_MIN = 2

export interface EffectifsAccueil {
  besoins: number
  realisations: number
  services: number
  /** Pays ouverts et villes, 0 vitrine compris : la rubrique « Près de chez vous » vit dès qu'il y en a un. */
  lieux: number
  selections: number
}

export interface RangeesAccueil {
  besoins: boolean
  realisations: boolean
  services: boolean
  villes: boolean
  selections: boolean
}

/** Quelles rangées de l'accueil s'affichent : en dessous du seuil, une rangée paraît vide et l'accueil est plus net sans elle. */
export function rangeesAccueil(effectifs: EffectifsAccueil): RangeesAccueil {
  return {
    besoins: effectifs.besoins >= ACCUEIL_RANGEE_MIN,
    realisations: effectifs.realisations >= ACCUEIL_RANGEE_MIN,
    services: effectifs.services >= ACCUEIL_RANGEE_MIN,
    villes: effectifs.lieux > 0,
    selections: effectifs.selections >= SELECTIONS_MIN,
  }
}

export interface VilleAccueil {
  cle: string
  nom: string
  href: string
  nombre: number
}

export interface PaysAccueil extends VilleAccueil {
  villes: VilleAccueil[]
}

export interface VillesAccueil {
  /** Les villes les plus fournies, en grand (jamais une ville sans vitrine). */
  grandes: VilleAccueil[]
  /** Tous les pays ouverts, chacun avec TOUTES ses villes (liste repliable). */
  pays: PaysAccueil[]
}

export const VILLES_EN_GRAND_MAX = 6

function entreeLieu(lieu: LieuExplorerDTO): VilleAccueil {
  return { cle: `${lieu.pays}-${lieu.slug}`, nom: lieu.libelle, href: lieu.ville === null ? cheminLieu(lieu.pays) : cheminLieu(lieu.pays, lieu.slug), nombre: lieu.nombre }
}

/** « Près de chez vous » : l'API donne les lieux du plus fourni au moins fourni ; on garde cet ordre. */
export function composerVilles(lieux: readonly LieuExplorerDTO[]): VillesAccueil {
  return {
    grandes: lieux.filter((lieu) => lieu.ville !== null && lieu.nombre > 0).slice(0, VILLES_EN_GRAND_MAX).map(entreeLieu),
    pays: lieux.filter((lieu) => lieu.ville === null).map((pays) => ({
      ...entreeLieu(pays),
      villes: lieux.filter((lieu) => lieu.ville !== null && lieu.pays === pays.pays).map(entreeLieu),
    })),
  }
}

export interface RechercheFrequente {
  libelle: string
  href: string
}

export const RECHERCHES_FREQUENTES_MAX = 3

/**
 * Recherches proposées sous le champ, tirées de vitrines réelles : le métier et la ville d'une personne présente, donc jamais une impasse. Les
 * métiers d'un seul mot passent d'abord (plus lisibles), une seule proposition par métier ; la dernière n'a pas de ville.
 */
export function recherchesFrequentes(vitrines: readonly Pick<CarteVitrineDTO, 'metier' | 'ville'>[], lieux: readonly LieuExplorerDTO[]): RechercheFrequente[] {
  const villes = new Map(lieux.filter((lieu) => lieu.ville !== null && lieu.nombre > 0).map((lieu) => [lieu.libelle.toLowerCase(), lieu]))
  const vus = new Set<string>()
  const candidats = vitrines.filter(({ metier }) => {
    const cle = metier.trim().toLowerCase()
    if (cle === '' || vus.has(cle)) return false
    vus.add(cle)
    return true
  })
  const enUnMot = (metier: string): number => (/\s/.test(metier.trim()) ? 1 : 0)
  return [...candidats].sort((a, b) => enUnMot(a.metier) - enUnMot(b.metier)).slice(0, RECHERCHES_FREQUENTES_MAX).map(({ metier, ville }, index) => {
    const terme = metier.trim().toLowerCase()
    const lieu = index < RECHERCHES_FREQUENTES_MAX - 1 && ville ? villes.get(ville.toLowerCase()) : undefined
    const params = new URLSearchParams({ q: terme })
    if (lieu) {
      params.set('pays', lieu.pays.toLowerCase())
      params.set('ville', lieu.slug)
    }
    return { libelle: lieu ? `${terme} à ${lieu.libelle}` : terme, href: `${EXPLORER_CHEMIN}/recherche?${params.toString()}` }
  })
}

/** Nom court d'une personne pour une légende étroite : « Dr Christelle Abena » donne « Christelle ». */
export function prenomDe(nomAffiche: string): string {
  const mots = nomAffiche.split(/\s+/).filter((mot) => mot !== '' && !/^(dr|pr|me)\.?$/i.test(mot))
  return mots[0] ?? nomAffiche
}

const enSlug = (texte: string): string => normaliserTerme(texte).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** La ville saisie par un professionnel (« fresnes », « Yaounde ») est-elle cette ville de la liste d'Explorer ? Casse, accents et tirets ignorés. */
export function estLaVille(saisie: string | null, libelle: string): boolean {
  return saisie !== null && enSlug(saisie) === enSlug(libelle)
}

/**
 * Suite du sous-titre d'un pays : « dans 3 villes », « Douala ». `null` quand des vitrines n'ont pas de ville reconnue (la somme des villes ne fait
 * pas le total) : citer une ville serait alors faux.
 */
export function villesDuPays(total: number, garnies: readonly Pick<EnfantExplorerDTO, 'libelle' | 'nombre'>[]): string | null {
  if (garnies.length === 0 || garnies.reduce((somme, ville) => somme + ville.nombre, 0) !== total) return null
  return garnies.length > 1 ? `dans ${garnies.length} villes` : (garnies[0]?.libelle ?? null)
}

/** Forme d'une liste selon le nombre final de vitrines : jamais une petite carte seule au milieu du vide. */
export type FormeListe = 'seule' | 'duo' | 'trio' | 'grille'

export function formeListe(nombre: number): FormeListe {
  if (nombre === 1) return 'seule'
  if (nombre === 2 || nombre === 4) return 'duo'
  return nombre === 3 ? 'trio' : 'grille'
}

/** Premier nombre de colonnes (par ordre de préférence) dont la dernière rangée n'a pas une carte seule ; à défaut, le premier. */
export function colonnesSansOrpheline(cellules: number, preferees: readonly number[]): number {
  return preferees.find((colonnes) => colonnes <= cellules && cellules % colonnes !== 1) ?? preferees[0] ?? 1
}

const MOT_SIGNIFICATIF_MIN = 4
const RACINE_MIN = 5
const TERMINAISON_MAX = 3
const motsDe = (texte: string): string[] => enSlug(texte).split('-').filter((mot) => mot.length >= MOT_SIGNIFICATIF_MIN)

/** « Développeuse web » répond à « Développeur web », « Photographe de mariage » à « Photographe » ; « Vidéaste » non. Le genre est ignoré. */
export function metierCorrespond(metier: string, libelle: string): boolean {
  const attendus = motsDe(libelle)
  const mots = motsDe(metier)
  return attendus.length > 0 && attendus.every((attendu) => {
    const racine = attendu.slice(0, Math.max(RACINE_MIN, attendu.length - TERMINAISON_MAX))
    return mots.some((mot) => mot.startsWith(racine))
  })
}

/** Ce que la page « Domaines » garde des services d'un domaine : une photo et des métiers, jamais la réponse entière. */
export interface IllustrationDomaine {
  photo: MediaDTO | null
  /** Quelques métiers réellement présents, tels que les professionnels les écrivent. */
  metiers: string[]
}

export interface DomaineIllustre extends ElementFilDTO, IllustrationDomaine {
  nombre: number
  href: string
}

export const DOMAINE_METIERS_MAX = 3

/** Photo choisie par l'API (un travail d'une vitrine du domaine), à défaut celle d'un service, et métiers présents, par slug de domaine. « Développeuse web » après « Développeur web » n'apprend rien : au genre près, un métier n'est dit qu'une fois. */
export function illustrationsDomaines(rayons: readonly RayonServicesExplorerDTO[]): Record<string, IllustrationDomaine> {
  return Object.fromEntries(rayons.map(({ slug, photo, services }) => {
    const metiers = services.reduce<string[]>((dits, { vitrine: { metier } }) => (dits.some((dit) => metierCorrespond(dit, metier) || metierCorrespond(metier, dit)) ? dits : [...dits, metier]), [])
    return [slug, { photo: photo ?? services.find(({ image }) => image !== null)?.image ?? null, metiers: metiers.slice(0, DOMAINE_METIERS_MAX) }]
  }))
}

function photoDeBesoin(slug: string): MediaDTO | null {
  const besoin = EXPLORER_BESOINS.find(({ domaineSlug }) => domaineSlug === slug)
  return besoin ? { id: besoin.visuel, url: urlVisuelBesoin(besoin.visuel), srcset: '', ...TUILE_BESOIN } : null
}

/** Page « Domaines » : chaque domaine avec la photo d'un travail réel (à défaut celle du besoin associé) et des métiers présents. */
export function illustrerDomaines(domaines: readonly EnfantExplorerDTO[], illustrations: Readonly<Record<string, IllustrationDomaine>>): DomaineIllustre[] {
  return domaines.map(({ slug, libelle, nombre }) => ({
    slug, libelle, nombre, href: cheminCategorie(slug),
    photo: illustrations[slug]?.photo ?? photoDeBesoin(slug),
    metiers: illustrations[slug]?.metiers ?? [],
  }))
}

/** Domaines montrés en grand chaque jour. */
export const DOMAINES_DU_JOUR = 4

export interface DomainesComposes {
  /** En grand, avec photo : seulement des domaines où il y a quelqu'un. */
  duJour: DomaineIllustre[]
  /** Tous les autres, dans l'ordre de l'API. */
  autres: DomaineIllustre[]
}

/** Quatre domaines en grand, différents chaque jour (chacun passe à son tour, aucun classement) ; les autres en liste. Aucun domaine n'est perdu. */
export function composerDomaines(domaines: readonly DomaineIllustre[], jour: Date): DomainesComposes {
  const illustres = domaines.filter(({ nombre, photo }) => nombre > 0 && photo !== null)
  const debut = illustres.length === 0 ? 0 : (Math.floor(jour.getTime() / MS_PAR_JOUR) * DOMAINES_DU_JOUR) % illustres.length
  const duJour = [...illustres.slice(debut), ...illustres.slice(0, debut)].slice(0, DOMAINES_DU_JOUR)
  return { duJour, autres: domaines.filter((domaine) => !duJour.includes(domaine)) }
}
