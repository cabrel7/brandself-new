// Hero d'Explorer : réglages du dessin animé « les fils qui se rejoignent » (canvas 2D, côté client seulement).
export const FILS_HERO = {
  nombre: 58,
  nombreMobile: 38,
  /** Sous cette largeur (px), le dessin passe en version mobile : zone dédiée sous le texte (lg de Tailwind). */
  largeurMobile: 1024,
  /** Densité de pixels plafonnée : le coût du dessin reste constant sur les écrans denses. */
  densiteMax: 1.5,
  /** Variables CSS des trois couleurs de fils (terracotta, bordeaux, ocre) et de leur opacité. */
  couleurs: ['--fil-1', '--fil-2', '--fil-3'],
  opacite: '--fil-opacite',
  opaciteDefaut: 0.5,
  /** Image maximale entre deux dessins (ms) : une pause d'onglet ne fait pas « sauter » l'animation. */
  pasMaxMs: 50,
  vitesse: 0.001,
} as const

/** Rouge-vert-bleu d'une couleur `#rrggbb` (les variables CSS des fils sont déclarées en hexadécimal). */
export function hexVersRgb(hex: string): [number, number, number] | null {
  const brut = hex.trim().replace('#', '')
  if (!/^[0-9a-fA-F]{6}$/.test(brut)) return null
  return [0, 2, 4].map((i) => Number.parseInt(brut.slice(i, i + 2), 16)) as [number, number, number]
}
