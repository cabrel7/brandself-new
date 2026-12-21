// Règles pures du message « Une nouvelle version est disponible » (aucune dépendance Vue, testables hors navigateur).
// Règle : jamais lors de la toute première installation du service worker, jamais par-dessus un autre message.

/**
 * Éléments qui comptent comme « un autre message à l'écran » : fenêtres, alertes et invite d'installation.
 * Le message de mise à jour lui-même (`role="status"`) n'en fait pas partie.
 */
export const SELECTEUR_AUTRE_MESSAGE = [
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="alert"]:not(:empty)', // une zone d'alerte vide (ex. agenda du studio) n'est pas un message
  '[aria-modal="true"]',
  '[data-pwa-install]',
].join(',')

/**
 * Le message de mise à jour n'existe que dans le studio : c'est la seule partie installable de l'application. La landing,
 * les tarifs et les vitrines se chargent depuis le réseau (aucune page en cache) : il n'y a rien à « actualiser ».
 */
export function cheminAvecMiseAJour(chemin: string): boolean {
  return chemin === '/studio' || chemin.startsWith('/studio/')
}

export interface EtatInstallationWorker {
  /**
   * Une page était déjà contrôlée par un service worker AU MOMENT de `updatefound`, avant que le nouveau ne s'active.
   * Faux à la première visite : le service worker s'installe puis prend la main (`skipWaiting` + `clients.claim`),
   * ce qui n'est pas une mise à jour.
   */
  controleurAvantInstallation: boolean
  etat: ServiceWorkerState
}

/** Vrai seulement quand un NOUVEAU service worker vient de remplacer un ancien qui contrôlait déjà la page. */
export function nouvelleVersionActivee(entree: EtatInstallationWorker): boolean {
  return entree.controleurAvantInstallation && entree.etat === 'activated'
}

export interface ContexteBandeauMiseAJour {
  miseAJourPrete: boolean
  autreMessageOuvert: boolean
}

/** Le message n'apparaît que s'il y a une mise à jour ET qu'aucun autre message n'est ouvert (un seul message à la fois). */
export function bandeauAffichable(contexte: ContexteBandeauMiseAJour): boolean {
  return contexte.miseAJourPrete && !contexte.autreMessageOuvert
}
