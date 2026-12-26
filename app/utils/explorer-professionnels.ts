// Explorer : page « Professionnels », trois vues (par métier, par ville, de A à Z). L'API trie et donne, pour chaque ligne, sa clé
// de regroupement (`groupes`) ; le client regroupe les lignes consécutives qui partagent cette clé.
import type { FicheProfessionnelExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_TRIS_PROFESSIONNELS } from '#shared/explorer'
import type { ExplorerTriProfessionnels } from '#shared/explorer'

export interface VueProfessionnels {
  tri: ExplorerTriProfessionnels
  libelle: string
}

export const VUES_PROFESSIONNELS: readonly VueProfessionnels[] = [
  { tri: 'metier', libelle: 'Par métier' },
  { tri: 'ville', libelle: 'Par ville' },
  { tri: 'nom', libelle: 'De A à Z' },
]

/** Vue ouverte par défaut sur la page (le tri par défaut de l'API est un autre sujet : la page envoie toujours `tri`). */
export const VUE_PAR_DEFAUT: ExplorerTriProfessionnels = 'metier'

export function estTriProfessionnels(valeur: unknown): valeur is ExplorerTriProfessionnels {
  return (EXPLORER_TRIS_PROFESSIONNELS as readonly unknown[]).includes(valeur)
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

function titreDuGroupe(tri: ExplorerTriProfessionnels, premiere: LigneProfessionnel): string {
  if (tri === 'metier') return premiere.vitrine.metier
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
