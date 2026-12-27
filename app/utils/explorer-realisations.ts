// Explorer, page Réalisations : composition du mur. Chaque image garde son format ; dans une rangée, toutes ont la même hauteur et des largeurs
// proportionnelles à leur format. Fonctions pures, sans Vue.
import type { RealisationExplorerDTO } from '#shared/dto/explorer'
import type { FiltresListeExplorer } from './explorer-filtres'
import { hrefPageExplorer } from './explorer-liste'
import { CHEMIN_REALISATIONS } from './explorer-nav'

export function hrefRealisations(filtres: FiltresListeExplorer, page = 1): string {
  return hrefPageExplorer(CHEMIN_REALISATIONS, { domaine: filtres.domaine, lieu: filtres.lieu }, page)
}

export interface TableauRealisations {
  /** Pièce maîtresse, avec son texte à côté ; `null` quand il reste trop peu d'images. */
  grande: RealisationExplorerDTO | null
  /** Une fois sur deux, la pièce maîtresse passe à droite. */
  inverse: boolean
  rangees: RealisationExplorerDTO[][]
}

/** Images par tableau : trois tableaux par page de 24, donc jamais un tableau coupé quand la suite se charge. */
export const TABLEAU_TAILLE = 8
const RANGEE_MIN = 2
const RANGEE_MAX = 4
/** Somme des formats (largeur / hauteur) visée pour chaque rangée : une rangée haute, puis une rangée basse. */
const FORMATS_VISES = [2.7, 4.2] as const
/** Sous ce nombre, une pièce maîtresse laisserait une image seule. */
const GRANDE_MIN = 3

export function formatImage({ image }: Pick<RealisationExplorerDTO, 'image'>): number {
  return image.hauteur > 0 ? image.largeur / image.hauteur : 1
}

/** Toutes les façons de couper `nombre` images en rangées de 2 à 4 (une image seule reste seule). */
function decoupages(nombre: number): number[][] {
  if (nombre === 0) return [[]]
  if (nombre < RANGEE_MIN) return [[nombre]]
  const listes: number[][] = []
  for (let taille = RANGEE_MIN; taille <= Math.min(RANGEE_MAX, nombre); taille += 1) {
    if (nombre - taille === 1) continue
    for (const suite of decoupages(nombre - taille)) listes.push([taille, ...suite])
  }
  return listes
}

/** Rangées dont la hauteur approche le mieux l'alternance haute puis basse, sans jamais changer l'ordre des images. */
export function couperEnRangees(realisations: readonly RealisationExplorerDTO[], decalage = 0): RealisationExplorerDTO[][] {
  let meilleur: { ecart: number, rangees: RealisationExplorerDTO[][] } | null = null
  for (const tailles of decoupages(realisations.length)) {
    let debut = 0
    let ecart = 0
    const rangees = tailles.map((taille, index) => {
      const rangee = realisations.slice(debut, debut + taille)
      debut += taille
      const vise = FORMATS_VISES[(index + decalage) % FORMATS_VISES.length] ?? FORMATS_VISES[0]
      ecart += (rangee.reduce((somme, realisation) => somme + formatImage(realisation), 0) - vise) ** 2
      return rangee
    })
    if (meilleur === null || ecart < meilleur.ecart) meilleur = { ecart, rangees }
  }
  return meilleur?.rangees ?? []
}

export function composerMur(realisations: readonly RealisationExplorerDTO[]): TableauRealisations[] {
  const tableaux: TableauRealisations[] = []
  for (let debut = 0; debut < realisations.length; debut += TABLEAU_TAILLE) {
    const groupe = realisations.slice(debut, debut + TABLEAU_TAILLE)
    const rang = tableaux.length
    // Une image large tient mieux la grande place ; à défaut, la première.
    const grande = groupe.length < GRANDE_MIN ? null : (groupe.find((realisation) => formatImage(realisation) > 1) ?? groupe[0] ?? null)
    tableaux.push({ grande, inverse: rang % 2 === 1, rangees: couperEnRangees(groupe.filter((realisation) => realisation !== grande), rang) })
  }
  return tableaux
}
