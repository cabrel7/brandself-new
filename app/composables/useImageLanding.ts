import { IMAGES } from '~/data/landing'

/** Clé d'une image de démonstration de la page d'accueil (voir `IMAGES`). */
export type CleImageLanding = keyof typeof IMAGES

/**
 * Jeu de largeurs de base des photos de la page d'accueil : une photo n'existe qu'en deux variantes au plus (480 et 960 px),
 * jamais une largeur libre. Chaque variante est redimensionnée à la volée par le serveur : moins de variantes = moins de travail
 * serveur et une même URL réutilisée par tous les cadres qui montrent la photo (le navigateur ne la télécharge qu'une fois).
 * `vignette` : photo d'un cadre téléphone (≈ 340 px d'affichage) ; `grande` : photo pleine largeur (cartes « Pour qui », portrait).
 */
// Les composants passent `densities="1"` à NuxtImg : les fichiers sources font 1000 px de large, une version 2x ne serait qu'un agrandissement plus lourd.
export const LARGEURS_LANDING = { vignette: 480, grande: 960 } as const

export type TailleLanding = keyof typeof LARGEURS_LANDING

export interface ImageLanding {
  src: string
  alt: string
  width: number
  height: number
  /** Largeur de la variante demandée (`480px`) : l'unique candidat du `srcset`, déclaré en descripteur `w`. */
  sizes: string
}

// Dimensions intrinsèques des fichiers de `public/landing/` : elles réservent la place avant le chargement (pas de décalage de mise en page).
const DIMENSIONS: Record<CleImageLanding, { width: number, height: number }> = {
  medecin: { width: 1000, height: 738 },
  medecine: { width: 1000, height: 1049 },
  avocat: { width: 1000, height: 1256 },
  coach: { width: 1000, height: 1500 },
  photographe: { width: 1000, height: 1450 },
  stethoscope: { width: 1000, height: 667 },
  google: { width: 272, height: 92 },
}

/**
 * Image de démonstration avec ses dimensions déclarées. `taille` choisit l'une des deux largeurs normalisées
 * (`LARGEURS_LANDING`), jamais agrandie au-delà du fichier source, avec le même rapport.
 */
export function useImageLanding(cle: CleImageLanding, taille: TailleLanding = 'vignette'): ImageLanding {
  const { width, height } = DIMENSIONS[cle]
  const cible = Math.min(LARGEURS_LANDING[taille], width)
  return { ...IMAGES[cle], width: cible, height: Math.round((cible * height) / width), sizes: `${cible}px` }
}
