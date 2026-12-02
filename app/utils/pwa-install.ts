// S15 : règles pures de la fenêtre d'installation (aucune dépendance Vue, testables hors navigateur).
// Règle : jamais à la 1re visite, jamais pendant une saisie, jamais si un autre message s'affiche,
// « Plus tard » = 30 jours, deux refus = plus jamais. Mêmes limites sur tous les appareils.

export const CLE_STOCKAGE_INSTALLATION = 'pwa_install_stats'
export const DELAI_REPORT_JOURS = 30
export const REFUS_MAX = 2
/** Première visite exclue : la fenêtre n'apparaît qu'à partir de la 2e. */
export const VISITES_MIN = 2

const MS_PAR_JOUR = 24 * 60 * 60 * 1000

/** Routes où la fenêtre n'apparaît jamais (parcours de connexion et consentement d'un assistant). */
const PREFIXES_EXCLUS = ['/connexion', '/studio/assistants/autorisation']

export type TypeAppareil = 'mobile' | 'tablette' | 'ordinateur' | 'inconnu'
export type OrigineInstallation = 'studio' | 'marketing'

export interface EtatInstallation {
  visites: number
  refus: number
  /** Horodatage (ms) avant lequel la fenêtre ne revient pas ; null si aucun report. */
  reportJusqua: number | null
  /** Horodatage (ms) posé AU MOMENT où la fenêtre est affichée. */
  dernierAffichage: number | null
}

export interface ContexteAffichage {
  chemin: string
  maintenant: number
  dejaInstalle: boolean
  /** Le navigateur sait installer (événement natif reçu) ou iOS Safari (instructions manuelles). */
  installable: boolean
  saisieEnCours: boolean
  messageOuvert: boolean
  /** Déjà proposée pendant cette session : une seule fois par session. */
  dejaProposeSession: boolean
}

export const ETAT_INITIAL: EtatInstallation = { visites: 0, refus: 0, reportJusqua: null, dernierAffichage: null }

function nombreOuNull(valeur: unknown): number | null {
  return typeof valeur === 'number' && Number.isFinite(valeur) ? valeur : null
}

function entierPositif(valeur: unknown): number {
  return typeof valeur === 'number' && Number.isFinite(valeur) && valeur > 0 ? Math.floor(valeur) : 0
}

/** Lit un état stocké sans jamais lever : valeur absente, corrompue ou d'un ancien format = état initial. */
export function lireEtat(brut: string | null): EtatInstallation {
  if (!brut) return { ...ETAT_INITIAL }
  try {
    const donnees: unknown = JSON.parse(brut)
    if (typeof donnees !== 'object' || donnees === null) return { ...ETAT_INITIAL }
    const d = donnees as Record<string, unknown>
    return {
      visites: entierPositif(d.visites),
      refus: entierPositif(d.refus),
      reportJusqua: nombreOuNull(d.reportJusqua),
      dernierAffichage: nombreOuNull(d.dernierAffichage),
    }
  }
  catch {
    return { ...ETAT_INITIAL }
  }
}

export function avecVisite(etat: EtatInstallation): EtatInstallation {
  return { ...etat, visites: etat.visites + 1 }
}

export function avecAffichage(etat: EtatInstallation, maintenant: number): EtatInstallation {
  return { ...etat, dernierAffichage: maintenant }
}

/** « Plus tard » (bouton, Échap, croix) : la fenêtre revient dans 30 jours, sans compter comme un refus. */
export function avecPlusTard(etat: EtatInstallation, maintenant: number): EtatInstallation {
  return { ...etat, reportJusqua: maintenant + DELAI_REPORT_JOURS * MS_PAR_JOUR }
}

/** Refus explicite (« Non merci », fermeture de la fenêtre native) : compte pour un refus, et 30 jours d'attente. */
export function avecRefus(etat: EtatInstallation, maintenant: number): EtatInstallation {
  return { ...avecPlusTard(etat, maintenant), refus: etat.refus + 1 }
}

export function cheminAutorise(chemin: string): boolean {
  if (PREFIXES_EXCLUS.some((prefixe) => chemin === prefixe || chemin.startsWith(`${prefixe}/`))) return false
  return chemin === '/' || chemin === '/tarifs' || chemin.startsWith('/studio/')
}

/**
 * Pages où le code PWA (invite, comptage des visites, service worker) est chargé : les pages où l'invite peut s'afficher,
 * plus `/studio` seul, la page d'arrivée après la connexion (l'invite n'y est pas proposée mais la visite y est comptée
 * et le service worker enregistré, comme avant S13-A). Jamais une vitrine, ni l'administration, ni `/connexion`.
 */
export function cheminPwa(chemin: string): boolean {
  return cheminAutorise(chemin) || chemin === '/studio'
}

export function origineDuChemin(chemin: string): OrigineInstallation {
  return chemin.startsWith('/studio/') ? 'studio' : 'marketing'
}

export function peutAfficher(etat: EtatInstallation, contexte: ContexteAffichage): boolean {
  if (contexte.dejaInstalle || !contexte.installable) return false
  if (contexte.dejaProposeSession || contexte.saisieEnCours || contexte.messageOuvert) return false
  if (!cheminAutorise(contexte.chemin)) return false
  if (etat.visites < VISITES_MIN) return false
  if (etat.refus >= REFUS_MAX) return false
  if (etat.reportJusqua !== null && contexte.maintenant < etat.reportJusqua) return false
  if (etat.dernierAffichage !== null && contexte.maintenant - etat.dernierAffichage < DELAI_REPORT_JOURS * MS_PAR_JOUR) return false
  return true
}

/** Détection de l'appareil depuis le user-agent (insensible à la casse : « iPhone », « Android », « Mobile »…). */
export function typeAppareil(userAgent: string): TypeAppareil {
  if (!userAgent) return 'inconnu'
  const ua = userAgent.toLowerCase()
  if (/ipad|tablet/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua))) return 'tablette'
  if (/iphone|ipod|android|mobile/.test(ua)) return 'mobile'
  return 'ordinateur'
}

const LIBELLES_APPAREIL_INSTALLATION: Record<TypeAppareil, string> = {
  mobile: 'sur votre téléphone',
  tablette: 'sur votre tablette',
  ordinateur: 'sur cet ordinateur',
  inconnu: 'sur votre appareil',
}

export function libelleAppareilInstallation(appareil: TypeAppareil): string {
  return LIBELLES_APPAREIL_INSTALLATION[appareil]
}

// ── Plateforme et instructions d'installation ────────────────────────────────────────────────
// Sur iOS aucun navigateur n'expose de bouton d'installation : l'utilisateur passe par « Partager » puis
// « Sur l'écran d'accueil ». Safari le permet depuis toujours, Chrome/Firefox/Edge depuis iOS 16.4.

export type FamillePlateforme = 'ios' | 'android' | 'ordinateur' | 'inconnu'
export type NavigateurInstallation = 'safari' | 'chrome' | 'firefox' | 'edge' | 'autre'

export interface PlateformeInstallation {
  famille: FamillePlateforme
  navigateur: NavigateurInstallation
  /** iPad ou iPadOS en mode « ordinateur » (Safari s'y déclare Macintosh). */
  tablette: boolean
  /** Version d'iOS lue dans le user-agent, ou null si elle n'y figure pas (iPadOS en mode ordinateur). */
  versionIos: { majeure: number; mineure: number } | null
  /** Navigateur intégré à une autre application (Instagram, Facebook, LinkedIn…) : aucune installation possible. */
  vueIntegree: boolean
}

/** Marqueurs de user-agent des navigateurs intégrés aux applications les plus courantes. */
const MARQUEURS_VUE_INTEGREE = /Instagram|FBAN|FBAV|FB_IAB|LinkedInApp|Snapchat|musical_ly|BytedanceWebview|TikTok|Twitter|MicroMessenger/

function detecterNavigateur(ua: string): NavigateurInstallation {
  if (/EdgiOS|EdgA|Edg\//.test(ua)) return 'edge'
  if (/FxiOS|Firefox/.test(ua)) return 'firefox'
  if (/OPR\/|OPT\/|SamsungBrowser|UCBrowser|DuckDuckGo/.test(ua)) return 'autre'
  if (/CriOS|Chrome\//.test(ua)) return 'chrome'
  if (/Safari\//.test(ua)) return 'safari'
  return 'autre'
}

function lireVersionIos(ua: string): PlateformeInstallation['versionIos'] {
  const trouve = /OS (\d+)_(\d+)/.exec(ua)
  if (!trouve) return null
  return { majeure: Number(trouve[1]), mineure: Number(trouve[2]) }
}

/**
 * Navigateur intégré à une application : marqueur connu, WebView Android (`; wv)`), ou iOS sans `Safari/` ni
 * marqueur de navigateur tiers (WKWebView de Gmail, Slack, Reddit… : seuls les vrais navigateurs déclarent Safari/).
 */
function estVueIntegree(ua: string, ios: boolean): boolean {
  if (MARQUEURS_VUE_INTEGREE.test(ua) || /; wv\)/.test(ua)) return true
  return ios && !/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

/** Détection pure (user-agent + nombre de points tactiles) : testable hors navigateur. */
export function detecterPlateformeInstallation(userAgent: string, maxTouchPoints = 0): PlateformeInstallation {
  const ua = userAgent ?? ''
  const iPadOsBureau = /Macintosh/.test(ua) && maxTouchPoints > 1
  const ios = /iPhone|iPad|iPod/.test(ua) || iPadOsBureau
  const famille: FamillePlateforme = !ua
    ? 'inconnu'
    : ios ? 'ios' : /Android/.test(ua) ? 'android' : /Windows|Macintosh|X11|CrOS|Linux/.test(ua) ? 'ordinateur' : 'inconnu'
  return {
    famille,
    navigateur: ua ? detecterNavigateur(ua) : 'autre',
    tablette: /iPad/.test(ua) || iPadOsBureau,
    versionIos: ios ? lireVersionIos(ua) : null,
    vueIntegree: ua !== '' && estVueIntegree(ua, ios),
  }
}

/** iOS avant 16.4 : seuls les navigateurs tiers n'ont pas encore « Sur l'écran d'accueil ». Version inconnue = on suppose récent. */
function navigateurIosTropAncien(p: PlateformeInstallation): boolean {
  if (p.navigateur === 'safari' || !p.versionIos) return false
  const { majeure, mineure } = p.versionIos
  return majeure < 16 || (majeure === 16 && mineure < 4)
}

/** iOS où « Partager > Sur l'écran d'accueil » est disponible dans ce navigateur : l'invite automatique peut s'y afficher. */
export function installationManuelleIos(p: PlateformeInstallation): boolean {
  return p.famille === 'ios' && !p.vueIntegree && !navigateurIosTropAncien(p)
}

export interface EtapeInstallation {
  texte: string
  /** Icône Phosphor. */
  icone: string
}

export interface InstructionsInstallation {
  /** Étapes numérotées ; vide quand l'installation n'est pas possible dans ce navigateur. */
  etapes: EtapeInstallation[]
  /** Précision honnête affichée sous les étapes (ou seule quand il n'y a aucune étape). */
  remarque: string | null
}

const ICONE_PARTAGER = 'i-ph-upload-simple'
const ICONE_ECRAN_ACCUEIL = 'i-ph-square-plus'
const ICONE_CONFIRMER = 'i-ph-check'
const ICONE_MENU = 'i-ph-dots-three-vertical'

function etapesIos(p: PlateformeInstallation): EtapeInstallation[] {
  let partager: string
  if (p.navigateur === 'safari') {
    partager = p.tablette
      ? 'Touchez Partager (ou le menu « … »), en haut de l’écran'
      : 'Touchez Partager (ou le menu « … »), en bas de l’écran'
  }
  else {
    partager = 'Touchez le bouton Partager, près de la barre d’adresse ou dans le menu « … »'
  }
  return [
    { texte: partager, icone: ICONE_PARTAGER },
    { texte: 'Faites défiler, puis touchez « Sur l’écran d’accueil » (ou « Ajouter à l’écran d’accueil »)', icone: ICONE_ECRAN_ACCUEIL },
    { texte: 'Touchez « Ajouter »', icone: ICONE_CONFIRMER },
  ]
}

/** Instructions d'installation manuelle adaptées à l'appareil et au navigateur, sans promesse que le navigateur ne tient pas. */
export function instructionsInstallation(p: PlateformeInstallation): InstructionsInstallation {
  if (p.vueIntegree) {
    const cible = p.famille === 'ios' ? 'Safari' : 'Chrome'
    return {
      etapes: [],
      remarque: `Cette page s’ouvre dans le navigateur d’une autre application, qui ne permet pas l’installation. Ouvrez cette page dans ${cible}, puis réessayez.`,
    }
  }
  if (p.famille === 'ios') {
    if (navigateurIosTropAncien(p)) {
      return {
        etapes: [],
        remarque: 'Ce navigateur ne permet pas l’installation sur votre version d’iOS. Ouvrez cette page dans Safari, puis réessayez.',
      }
    }
    return {
      etapes: etapesIos(p),
      remarque: p.navigateur === 'safari' ? null : 'Avec ce navigateur, l’installation demande iOS 16.4 ou plus récent. Sinon, ouvrez cette page dans Safari.',
    }
  }
  if (p.famille === 'android') {
    return {
      etapes: [
        { texte: p.navigateur === 'chrome' ? 'Ouvrez le menu « ⋮ » du navigateur' : 'Ouvrez le menu du navigateur', icone: ICONE_MENU },
        { texte: 'Touchez « Installer l’application » ou « Ajouter à l’écran d’accueil »', icone: ICONE_ECRAN_ACCUEIL },
        { texte: 'Confirmez', icone: ICONE_CONFIRMER },
      ],
      remarque: null,
    }
  }
  if (p.famille === 'ordinateur') {
    if (p.navigateur === 'chrome' || p.navigateur === 'edge') {
      return {
        etapes: [
          { texte: 'Cliquez sur l’icône d’installation à droite de la barre d’adresse, ou cherchez « Installer » dans le menu du navigateur', icone: 'i-ph-download-simple' },
        ],
        remarque: 'Si aucune icône d’installation n’apparaît, l’application est peut-être déjà installée, ou vous êtes en navigation privée.',
      }
    }
    if (p.navigateur === 'safari') {
      return {
        etapes: [{ texte: 'Dans le menu « Fichier », choisissez « Ajouter au Dock »', icone: ICONE_ECRAN_ACCUEIL }],
        remarque: 'Disponible dans Safari 17 (macOS Sonoma) ou plus récent.',
      }
    }
    if (p.navigateur === 'firefox') {
      return {
        etapes: [],
        remarque: 'Firefox ne propose pas l’installation sur ordinateur. Ouvrez cette page dans Chrome ou Edge pour l’installer.',
      }
    }
  }
  return {
    etapes: [],
    remarque: 'Cherchez « Installer l’application » ou « Ajouter à l’écran d’accueil » dans le menu de votre navigateur. S’il ne le propose pas, essayez Chrome, Edge ou Safari.',
  }
}

/** Titre de la feuille d'installation iOS : l'appareil réel, pas « iPhone » pour un iPad. */
export function libelleAppareilIos(p: PlateformeInstallation): string {
  return p.tablette ? 'sur votre iPad' : 'sur votre iPhone'
}
