// Hero d'Explorer : réglages du dessin animé « les fils » (canvas 2D, côté client seulement).
// Quatre faisceaux de fils fins, nés à des endroits différents (gauche, centre, droite), qui ondulent par bruit et se croisent en nœuds qui dérivent.

export type CleCouleurFil = 'f1' | 'f2' | 'f3' | 'rose' | 'ocre'
export type Rgb = [number, number, number]
export type PointRelatif = readonly [number, number]

export interface ReglageFaisceau {
  /** Nombre de fils du faisceau (version bureau ; la version mobile en garde `PART_MOBILE`). */
  nombre: number
  /** Départ, nœud (bureau et mobile) et arrivée, en fractions de la largeur et de la hauteur du hero. */
  depart: PointRelatif
  noeud: PointRelatif
  noeudMobile: PointRelatif
  arrivee: PointRelatif
  ecartDepart: number
  ecartArrivee: number
  couleurs: readonly CleCouleurFil[]
  alpha: number
}

export const FILS_HERO = {
  /** Variables CSS (palette) des cinq couleurs de fils. */
  couleurs: { f1: '--fil-1', f2: '--fil-2', f3: '--fil-3', rose: '--fil-rose', ocre: '--fil-ocre' },
  /** Sous cette largeur (px) : composition de téléphone (nœuds près des bords haut et bas, moins de fils). */
  largeurMobile: 700,
  /** Sous cette largeur de fenêtre (px), téléphones et tablettes : UNE image fixe, aucune boucle (le processeur et la batterie restent libres). */
  largeurAnimee: 1024,
  /** Part des fils dessinés : le dessin garde sa forme avec bien moins de traits. */
  partBureau: 0.7,
  partMobile: 0.6,
  partMobileTroisieme: 0.5,
  /** Densité de pixels plafonnée : le coût du dessin reste constant sur les écrans denses. */
  densiteMax: 1.5,
  densiteMaxMobile: 2,
  /** Images par seconde au plus. */
  imagesParSeconde: 30,
  /** Image fixe (téléphone, tablette) : graine et instant choisis à l'œil, donc toujours la même image, celle dont le contraste a été mesuré. */
  imageFixe: { graine: 20261, instant: 24 },
  /** Image maximale entre deux dessins (s) : une pause d'onglet ne fait pas « sauter » l'animation. */
  pasMaxSecondes: 0.1,
  epaisseurFil: 0.75,
  /** Opacité retirée sous chaque ligne de texte et autour du champ (contrastes mesurés dans le pire cas). Clé : valeur de `data-masque`. */
  masques: { titre: 0.65, surtitre: 0.75, texte: 0.86, champ: 0.86 },
} as const

/** Repli si une variable CSS est illisible : mêmes valeurs que la palette par défaut. */
export const COULEURS_REPLI: Record<CleCouleurFil, Rgb> = { f1: [180, 83, 47], f2: [138, 47, 69], f3: [148, 100, 9], rose: [227, 160, 140], ocre: [210, 160, 78] }

/**
 * Quatre faisceaux répartis sur toute la largeur : un né à gauche (bas), un au centre (haut), un à droite (le nœud principal, vers
 * lequel la saisie attire), un né à gauche (haut). Les nœuds restent près des bords haut et bas, là où aucun texte ne les estompe.
 */
export const FAISCEAUX_HERO: readonly ReglageFaisceau[] = [
  { nombre: 104, depart: [-0.06, 0.96], noeud: [0.78, 0.62], noeudMobile: [0.74, 0.055], arrivee: [1.06, 0.3], ecartDepart: 0.42, ecartArrivee: 0.36, couleurs: ['f1', 'rose', 'f1', 'f2'], alpha: 0.34 },
  { nombre: 88, depart: [0.04, 1.1], noeud: [0.46, 0.92], noeudMobile: [0.22, 0.955], arrivee: [1.06, 0.08], ecartDepart: 0.34, ecartArrivee: 0.2, couleurs: ['f2', 'rose', 'f2', 'f1'], alpha: 0.3 },
  { nombre: 80, depart: [-0.06, 0.05], noeud: [0.26, 0.1], noeudMobile: [0.8, 0.93], arrivee: [1.06, 0.96], ecartDepart: 0.3, ecartArrivee: 0.3, couleurs: ['f3', 'ocre', 'f3', 'f1'], alpha: 0.28 },
  { nombre: 64, depart: [0.3, -0.1], noeud: [0.58, 0.08], noeudMobile: [0.3, 0.5], arrivee: [1.06, 0.62], ecartDepart: 0.24, ecartArrivee: 0.26, couleurs: ['f2', 'ocre', 'f3', 'rose'], alpha: 0.26 },
]

/** Rouge-vert-bleu d'une couleur `#rrggbb` (les variables CSS des fils sont déclarées en hexadécimal). */
export function hexVersRgb(hex: string): Rgb | null {
  const brut = hex.trim().replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(brut)) return null
  return [0, 2, 4].map((i) => Number.parseInt(brut.slice(i, i + 2), 16)) as Rgb
}

/** `rgba(r,g,b,a)` d'une couleur de fil. */
export function rgba(couleur: Rgb, alpha: number): string {
  return `rgba(${couleur[0]},${couleur[1]},${couleur[2]},${alpha})`
}

/** Générateur pseudo-aléatoire à graine (congruentiel) : graine aléatoire à chaque visite pour l'animation, constante pour l'image fixe. */
export function creerAlea(graineInitiale: number): () => number {
  let graine = graineInitiale | 0
  return () => {
    graine = (Math.imul(graine, 1664525) + 1013904223) | 0
    return (graine >>> 0) / 4294967296
  }
}

const TAILLE_BRUIT = 1024
const MASQUE_BRUIT = TAILLE_BRUIT - 1

/** Bruit de valeur 1D lissé, de -1 à 1. */
export function creerBruit(alea: () => number): (x: number) => number {
  const grille = new Float32Array(TAILLE_BRUIT)
  for (let i = 0; i < TAILLE_BRUIT; i += 1) grille[i] = alea() * 2 - 1
  return (x) => {
    const i = Math.floor(x)
    const f = x - i
    const u = f * f * (3 - 2 * f)
    const a = grille[i & MASQUE_BRUIT] ?? 0
    const b = grille[(i + 1) & MASQUE_BRUIT] ?? 0
    return a + (b - a) * u
  }
}

/** Interpolation lissée de 0 à 1. */
export function lisse(k: number): number {
  return k * k * (3 - 2 * k)
}
