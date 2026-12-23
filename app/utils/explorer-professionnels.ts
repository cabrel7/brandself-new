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
