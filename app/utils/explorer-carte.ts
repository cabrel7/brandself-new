// Carte de professionnel : initiales de repli quand la photo manque.
const NB_INITIALES = 2

export function initialesDe(nom: string): string {
  return nom
    .split(/\s+/)
    .filter((mot) => mot.length > 0)
    .slice(0, NB_INITIALES)
    .map((mot) => mot.charAt(0).toUpperCase())
    .join('')
}
