// Explorer : page « Professionnels », trois vues (par domaine, par ville, de A à Z). L'API trie et donne, pour chaque ligne, sa clé
// de regroupement (`groupes`) ; le client regroupe les lignes consécutives qui partagent cette clé.
import type { EnfantExplorerDTO, FicheProfessionnelExplorerDTO } from '#shared/dto/explorer'
import type { ExplorerTriProfessionnels } from '#shared/explorer'
import type { FiltresListeExplorer } from './explorer-filtres'
import { hrefPageExplorer } from './explorer-liste'
import { CHEMIN_PROFESSIONNELS } from './explorer-nav'

export interface VueProfessionnels {
  tri: ExplorerTriProfessionnels
  libelle: string
}

export const VUES_PROFESSIONNELS: readonly VueProfessionnels[] = [
  { tri: 'domaine', libelle: 'Par domaine' },
  { tri: 'ville', libelle: 'Par ville' },
  { tri: 'nom', libelle: 'De A à Z' },
]

/** Vue ouverte par défaut sur la page (le tri par défaut de l'API est un autre sujet : la page envoie toujours `tri`). */
export const VUE_PAR_DEFAUT: ExplorerTriProfessionnels = 'domaine'

/** Une vue proposée par la page (l'API connaît aussi `metier`, qui donnait presque un titre par personne). */
export function estTriProfessionnels(valeur: unknown): valeur is ExplorerTriProfessionnels {
  return VUES_PROFESSIONNELS.some(({ tri }) => tri === valeur)
}

export interface FiltresProfessionnels extends FiltresListeExplorer {
  /** Une partie du nom ou du métier. */
  q?: string
}

/** Adresse de la liste ; la vue par défaut n'a pas de paramètre (une seule adresse par page). */
export function hrefProfessionnels(filtres: FiltresProfessionnels, tri: ExplorerTriProfessionnels, page = 1): string {
  return hrefPageExplorer(CHEMIN_PROFESSIONNELS, { domaine: filtres.domaine, lieu: filtres.lieu, q: filtres.q, tri: tri === VUE_PAR_DEFAUT ? undefined : tri }, page)
}

/** Une ligne et sa clé de regroupement : les deux tableaux de l'API restent liés quand le défilement ajoute des pages. */
export interface LigneProfessionnel {
  vitrine: FicheProfessionnelExplorerDTO
  groupe: string | null
}

export function lignesProfessionnels(vitrines: readonly FicheProfessionnelExplorerDTO[], groupes: ReadonlyArray<string | null>): LigneProfessionnel[] {
  return vitrines.map((vitrine, index) => ({ vitrine, groupe: groupes[index] ?? null }))
}

export interface GroupeProfessionnels {
  /** Clé de l'API : opaque, jamais affichée. */
  cle: string
  titre: string
  vitrines: FicheProfessionnelExplorerDTO[]
}

const SANS_VILLE = 'Sans ville'
const SANS_DOMAINE = 'Autres métiers'
const CLE_SANS_DOMAINE = 'autres'

function titreDuGroupe(tri: ExplorerTriProfessionnels, premiere: LigneProfessionnel): string {
  if (tri === 'metier') return premiere.vitrine.metier
  if (tri === 'domaine') return premiere.vitrine.domaine?.libelle ?? SANS_DOMAINE
  if (tri === 'ville') return premiere.vitrine.ville ?? SANS_VILLE
  return (premiere.groupe ?? '').toUpperCase()
}

/**
 * Regroupe les lignes consécutives de même clé, y compris à la frontière de deux pages chargées (le groupe continue, son titre
 * n'est pas redessiné). Le titre vient de la première ligne du groupe, jamais de la clé.
 */
export function grouperProfessionnels(lignes: readonly LigneProfessionnel[], tri: ExplorerTriProfessionnels): GroupeProfessionnels[] {
  const groupes: GroupeProfessionnels[] = []
  for (const ligne of lignes) {
    const cle = ligne.groupe ?? ''
    const dernier = groupes.at(-1)
    if (dernier && dernier.cle === cle) dernier.vitrines.push(ligne.vitrine)
    else groupes.push({ cle, titre: titreDuGroupe(tri, ligne), vitrines: [ligne.vitrine] })
  }
  return groupes
}

/** Ancre d'un groupe : le domaine lui-même (adresse stable), sinon son rang. */
export function idGroupe(tri: ExplorerTriProfessionnels, groupe: Pick<GroupeProfessionnels, 'cle'>, rang: number): string {
  return `groupe-${tri === 'domaine' ? groupe.cle || CLE_SANS_DOMAINE : rang}`
}

export interface EntreeSommaire {
  libelle: string
  nombre: number | null
  /** `#groupe-sante` si le groupe est déjà dans la page, sinon l'adresse de la liste de ce domaine. */
  href: string
  dansLaPage: boolean
}

/** Sommaire de la vue par domaine : tous les domaines qui ont quelqu'un, puis les métiers sans domaine s'ils sont affichés. */
export function sommaireDomaines(domaines: readonly EnfantExplorerDTO[], groupes: readonly GroupeProfessionnels[], filtres: FiltresProfessionnels): EntreeSommaire[] {
  const presents = new Set(groupes.map(({ cle }) => cle))
  const entrees = domaines.filter(({ nombre }) => nombre > 0).map(({ slug, libelle, nombre }): EntreeSommaire => {
    const dansLaPage = presents.has(slug)
    return { libelle, nombre, dansLaPage, href: dansLaPage ? `#groupe-${slug}` : hrefProfessionnels({ ...filtres, domaine: slug }, 'domaine') }
  })
  return presents.has('') ? [...entrees, { libelle: SANS_DOMAINE, nombre: null, dansLaPage: true, href: `#groupe-${CLE_SANS_DOMAINE}` }] : entrees
}

export type FormeFiche = 'large' | 'duo' | 'trio'

/** Une rangée : un à trois professionnels, la place que chacun y prend, et le sens de la photo pour une fiche large. */
export interface RangeeProfessionnels<T> {
  forme: FormeFiche
  inverse: boolean
  elements: T[]
}

const RYTHME = [1, 2, 3] as const
const FORMES: Record<number, FormeFiche> = { 1: 'large', 2: 'duo', 3: 'trio' }

/**
 * Découpe une suite en rangées de 1, 2 puis 3 places, en boucle. `rang` compte les rangées de TOUTE la page : le rythme (et l'alternance gauche / droite
 * des fiches larges) ne repart jamais à zéro d'un groupe à l'autre.
 */
export function rythmer<T>(elements: readonly T[], rang: { rangees: number, larges: number }): RangeeProfessionnels<T>[] {
  const rangees: RangeeProfessionnels<T>[] = []
  for (let debut = 0; debut < elements.length;) {
    const taille = Math.min(RYTHME[rang.rangees % RYTHME.length] ?? 1, elements.length - debut)
    const forme = FORMES[taille] ?? 'large'
    rangees.push({ forme, inverse: forme === 'large' && rang.larges % 2 === 1, elements: elements.slice(debut, debut + taille) })
    if (forme === 'large') rang.larges += 1
    rang.rangees += 1
    debut += taille
  }
  return rangees
}

/** Suite de la page : des groupes d'une seule personne, réunis sur une même rangée, ou un groupe de plusieurs personnes avec ses propres rangées. */
export type PassageProfessionnels =
  | { type: 'reunis', rangee: RangeeProfessionnels<GroupeProfessionnels> }
  | { type: 'groupe', groupe: GroupeProfessionnels, rangees: RangeeProfessionnels<FicheProfessionnelExplorerDTO>[] }

export function composerProfessionnels(groupes: readonly GroupeProfessionnels[]): PassageProfessionnels[] {
  const rang = { rangees: 0, larges: 0 }
  const passages: PassageProfessionnels[] = []
  let seuls: GroupeProfessionnels[] = []
  const vider = (): void => {
    passages.push(...rythmer(seuls, rang).map((rangee): PassageProfessionnels => ({ type: 'reunis', rangee })))
    seuls = []
  }
  for (const groupe of groupes) {
    if (groupe.vitrines.length === 1) {
      seuls.push(groupe)
      continue
    }
    vider()
    passages.push({ type: 'groupe', groupe, rangees: rythmer(groupe.vitrines, rang) })
  }
  vider()
  return passages
}
