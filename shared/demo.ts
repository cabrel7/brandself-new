// Vitrines de démonstration (seed Explorer) : un nom d'utilisateur qui commence par ce préfixe est une vitrine fictive. C'est le seul
// marqueur, sans colonne ni migration : le seed l'écrit (server/db/seed-explorer-demo.ts), le vidage le retrouve par lui, et le SEO s'en sert
// pour ne jamais indexer ces vitrines (pages en noindex, hors sitemap, Explorer en noindex tant qu'il en existe une).
// Module PUR (aucun import Nuxt/Nitro) : utilisé par le serveur, l'application et les tests.

export const PREFIXE_USERNAME_DEMO = 'demo-'

/** Clé du contexte de requête (`event.context`) posée par le middleware quand une vitrine de démonstration existe ; lue au rendu des pages d'Explorer. */
export const CONTEXTE_EXPLORER_DEMO = 'explorerDemo'

/** Vrai si le nom d'utilisateur est celui d'une vitrine de démonstration (comparé en minuscules, comme tout nom normalisé). */
export function estUsernameDemo(username: string): boolean {
  return username.toLowerCase().startsWith(PREFIXE_USERNAME_DEMO)
}

/** Domaine de premier niveau réservé (RFC 6761) : il ne se résout jamais. Les comptes de démonstration ont une adresse `…@demo.jesuis.invalid`. */
const TLD_INJOIGNABLE = 'invalid'

/**
 * Vrai si l'adresse se termine par le domaine réservé `.invalid` : aucun e-mail ne peut lui être livré. Envoyé quand même, il rebondirait chez le
 * fournisseur et dégraderait la réputation de l'expéditeur. Accepte aussi la forme « Nom <adresse> ».
 */
export function estAdresseInjoignable(adresse: string): boolean {
  const domaine = (adresse.trim().replace(/>$/, '').split('@').pop() ?? '').toLowerCase()
  return domaine === TLD_INJOIGNABLE || domaine.endsWith(`.${TLD_INJOIGNABLE}`)
}
