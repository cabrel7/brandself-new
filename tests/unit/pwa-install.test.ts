import { describe, expect, it } from 'vitest'
import {
  DELAI_REPORT_JOURS,
  ETAT_INITIAL,
  avecAffichage,
  avecPlusTard,
  avecRefus,
  avecVisite,
  cheminAutorise,
  cheminPwa,
  detecterPlateformeInstallation,
  installationManuelleIos,
  instructionsInstallation,
  libelleAppareilInstallation,
  libelleAppareilIos,
  lireEtat,
  peutAfficher,
  typeAppareil,
} from '../../app/utils/pwa-install'
import type { ContexteAffichage, EtatInstallation } from '../../app/utils/pwa-install'

const MAINTENANT = 1_800_000_000_000
const JOUR = 24 * 60 * 60 * 1000

const contexte = (surcharge: Partial<ContexteAffichage> = {}): ContexteAffichage => ({
  chemin: '/studio/services',
  maintenant: MAINTENANT,
  dejaInstalle: false,
  installable: true,
  saisieEnCours: false,
  messageOuvert: false,
  dejaProposeSession: false,
  ...surcharge,
})

const etat = (surcharge: Partial<EtatInstallation> = {}): EtatInstallation => ({ ...ETAT_INITIAL, visites: 2, ...surcharge })

describe('fenêtre d’installation : quand l’afficher', () => {
  it('1re visite : rien', () => {
    expect(peutAfficher(avecVisite(ETAT_INITIAL), contexte())).toBe(false)
  })

  it('2e visite : affichage', () => {
    expect(peutAfficher(avecVisite(avecVisite(ETAT_INITIAL)), contexte())).toBe(true)
  })

  it('mêmes limites sur iOS : 1re visite = rien, même installable par instructions manuelles', () => {
    expect(peutAfficher(avecVisite(ETAT_INITIAL), contexte({ installable: true }))).toBe(false)
  })

  it('Échap / voile / croix = « Plus tard » : report de 30 jours, pas un refus', () => {
    const apres = avecPlusTard(etat(), MAINTENANT)
    expect(apres.reportJusqua).toBe(MAINTENANT + DELAI_REPORT_JOURS * JOUR)
    expect(apres.refus).toBe(0)
    expect(peutAfficher(apres, contexte({ maintenant: MAINTENANT + 29 * JOUR }))).toBe(false)
    expect(peutAfficher(apres, contexte({ maintenant: MAINTENANT + 31 * JOUR }))).toBe(true)
  })

  it('deux refus : plus jamais, même après 30 jours', () => {
    const unRefus = avecRefus(etat(), MAINTENANT)
    expect(unRefus.refus).toBe(1)
    expect(peutAfficher(unRefus, contexte({ maintenant: MAINTENANT + 31 * JOUR }))).toBe(true)
    const deuxRefus = avecRefus(unRefus, MAINTENANT + 31 * JOUR)
    expect(peutAfficher(deuxRefus, contexte({ maintenant: MAINTENANT + 400 * JOUR }))).toBe(false)
  })

  it('dernierAffichage posé à l’affichage : pas de retour avant 30 jours, même sans clic', () => {
    const affiche = avecAffichage(etat(), MAINTENANT)
    expect(affiche.dernierAffichage).toBe(MAINTENANT)
    expect(peutAfficher(affiche, contexte({ maintenant: MAINTENANT + 10 * JOUR }))).toBe(false)
    expect(peutAfficher(affiche, contexte({ maintenant: MAINTENANT + 30 * JOUR }))).toBe(true)
  })

  it.each(['/connexion', '/connexion/code', '/studio/assistants/autorisation'])('route %s : rien', (chemin) => {
    expect(peutAfficher(etat(), contexte({ chemin }))).toBe(false)
  })

  it('cheminPwa : accueil, tarifs, studio et page d’arrivée /studio (visite comptée, service worker) ; jamais une vitrine, l’administration ni /connexion', () => {
    for (const chemin of ['/', '/tarifs', '/studio', '/studio/profil']) expect(cheminPwa(chemin), chemin).toBe(true)
    for (const chemin of ['/dr-cabrel', '/dr-cabrel/services', '/connexion', '/connexion/code', '/admin', '/onboarding']) expect(cheminPwa(chemin), chemin).toBe(false)
    // L'invite elle-même n'est pas proposée sur /studio seul (cheminAutorise inchangé).
    expect(cheminAutorise('/studio')).toBe(false)
  })

  it('pages publiques d’une vitrine : rien ; accueil, tarifs et studio : autorisés', () => {
    expect(cheminAutorise('/dr-cabrel')).toBe(false)
    expect(cheminAutorise('/')).toBe(true)
    expect(cheminAutorise('/tarifs')).toBe(true)
    expect(cheminAutorise('/studio/profil')).toBe(true)
    expect(cheminAutorise('/studio/assistants')).toBe(true)
  })

  it('pendant une saisie : rien', () => {
    expect(peutAfficher(etat(), contexte({ saisieEnCours: true }))).toBe(false)
  })

  it('si un autre message ou une modale est ouvert : rien', () => {
    expect(peutAfficher(etat(), contexte({ messageOuvert: true }))).toBe(false)
  })

  it('déjà installée, non installable ou déjà proposée dans la session : rien', () => {
    expect(peutAfficher(etat(), contexte({ dejaInstalle: true }))).toBe(false)
    expect(peutAfficher(etat(), contexte({ installable: false }))).toBe(false)
    expect(peutAfficher(etat(), contexte({ dejaProposeSession: true }))).toBe(false)
  })
})

describe('fenêtre d’installation : stockage', () => {
  it('valeur absente, corrompue ou d’un ancien format : état initial sans lever', () => {
    expect(lireEtat(null)).toEqual(ETAT_INITIAL)
    expect(lireEtat('{pas du json')).toEqual(ETAT_INITIAL)
    expect(lireEtat('42')).toEqual(ETAT_INITIAL)
    expect(lireEtat(JSON.stringify({ refusals: 2, lastPrompt: 5 }))).toEqual(ETAT_INITIAL)
  })

  it('relit ce qui a été écrit, et rejette les types invalides', () => {
    const ecrit = avecRefus(avecAffichage(avecVisite(ETAT_INITIAL), 10), 20)
    expect(lireEtat(JSON.stringify(ecrit))).toEqual(ecrit)
    expect(lireEtat(JSON.stringify({ visites: 'x', refus: -3, reportJusqua: 'a', dernierAffichage: null }))).toEqual(ETAT_INITIAL)
  })
})

describe('fenêtre d’installation : appareil et texte', () => {
  it('détecte l’appareil sans tenir compte de la casse', () => {
    expect(typeAppareil('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari')).toBe('mobile')
    expect(typeAppareil('Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120 Mobile Safari/537')).toBe('mobile')
    expect(typeAppareil('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Safari')).toBe('tablette')
    expect(typeAppareil('Mozilla/5.0 (Linux; Android 14; SM-X900) Chrome/120 Safari/537')).toBe('tablette')
    expect(typeAppareil('Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537')).toBe('ordinateur')
    expect(typeAppareil('')).toBe('inconnu')
  })

  it('texte adapté à l’appareil', () => {
    expect(libelleAppareilInstallation('mobile')).toBe('sur votre téléphone')
    expect(libelleAppareilInstallation('ordinateur')).toBe('sur cet ordinateur')
    expect(libelleAppareilInstallation('tablette')).toBe('sur votre tablette')
  })
})

const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.111 Mobile/15E148 Safari/604.1',
  iphoneFirefox: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/125.0 Mobile/15E148 Safari/605.1.15',
  iphoneEdge: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/124.0 Version/17.0 Mobile/15E148 Safari/604.1',
  iphoneChromeAncien: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.0',
  ipadSafariBureau: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
  iphoneGmail: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  androidWebView: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0',
  androidFacebook: 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0]',
  desktopChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  desktopEdge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',
  desktopFirefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0',
  desktopSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
}

describe('installation : détection de la plateforme', () => {
  it.each([
    ['iPhone Safari', UA.iphoneSafari, 0, 'ios', 'safari'],
    ['iPhone Chrome (CriOS)', UA.iphoneChrome, 0, 'ios', 'chrome'],
    ['iPhone Firefox (FxiOS)', UA.iphoneFirefox, 0, 'ios', 'firefox'],
    ['iPhone Edge (EdgiOS)', UA.iphoneEdge, 0, 'ios', 'edge'],
    ['iPad en mode ordinateur (Macintosh + tactile)', UA.ipadSafariBureau, 5, 'ios', 'safari'],
    ['Mac sans écran tactile', UA.desktopSafari, 0, 'ordinateur', 'safari'],
    ['Android Chrome', UA.androidChrome, 5, 'android', 'chrome'],
    ['Windows Chrome', UA.desktopChrome, 0, 'ordinateur', 'chrome'],
    ['Windows Edge', UA.desktopEdge, 0, 'ordinateur', 'edge'],
    ['Linux Firefox', UA.desktopFirefox, 0, 'ordinateur', 'firefox'],
    ['user-agent vide', '', 0, 'inconnu', 'autre'],
  ] as const)('%s', (_nom, ua, tactile, famille, navigateur) => {
    const p = detecterPlateformeInstallation(ua, tactile)
    expect(p.famille).toBe(famille)
    expect(p.navigateur).toBe(navigateur)
  })

  it('iPad : tablette, version d’iOS lue quand elle figure dans le user-agent', () => {
    expect(detecterPlateformeInstallation(UA.ipadSafariBureau, 5).tablette).toBe(true)
    expect(detecterPlateformeInstallation(UA.iphoneSafari, 5).tablette).toBe(false)
    expect(detecterPlateformeInstallation(UA.iphoneSafari).versionIos).toEqual({ majeure: 17, mineure: 4 })
    expect(detecterPlateformeInstallation(UA.ipadSafariBureau, 5).versionIos).toBeNull()
  })

  it('vue web intégrée à une autre application', () => {
    expect(detecterPlateformeInstallation(UA.iphoneInstagram).vueIntegree).toBe(true)
    expect(detecterPlateformeInstallation(UA.androidFacebook).vueIntegree).toBe(true)
    expect(detecterPlateformeInstallation(UA.iphoneGmail).vueIntegree).toBe(true)
    expect(detecterPlateformeInstallation(UA.androidWebView).vueIntegree).toBe(true)
    expect(detecterPlateformeInstallation(UA.iphoneSafari).vueIntegree).toBe(false)
    expect(detecterPlateformeInstallation(UA.iphoneChrome).vueIntegree).toBe(false)
    expect(detecterPlateformeInstallation(UA.iphoneFirefox).vueIntegree).toBe(false)
    expect(detecterPlateformeInstallation(UA.ipadSafariBureau, 5).vueIntegree).toBe(false)
    expect(detecterPlateformeInstallation(UA.androidChrome).vueIntegree).toBe(false)
  })

  it('installation manuelle iOS : tous les navigateurs, sauf vue intégrée et navigateur tiers avant iOS 16.4', () => {
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.iphoneSafari))).toBe(true)
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.iphoneChrome))).toBe(true)
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.iphoneFirefox))).toBe(true)
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.iphoneEdge))).toBe(true)
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.ipadSafariBureau, 5))).toBe(true)
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.iphoneChromeAncien))).toBe(false)
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.iphoneInstagram))).toBe(false)
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.androidChrome, 5))).toBe(false)
    expect(installationManuelleIos(detecterPlateformeInstallation(UA.desktopChrome))).toBe(false)
  })

  it('l’invite automatique reste soumise aux règles S15 pour les navigateurs iOS tiers', () => {
    const installable = installationManuelleIos(detecterPlateformeInstallation(UA.iphoneChrome))
    expect(peutAfficher(etat({ visites: 1 }), contexte({ installable }))).toBe(false)
    expect(peutAfficher(etat(), contexte({ installable, saisieEnCours: true }))).toBe(false)
    expect(peutAfficher(etat(), contexte({ installable }))).toBe(true)
  })
})

describe('installation : instructions par plateforme', () => {
  const instructions = (ua: string, tactile = 0) => instructionsInstallation(detecterPlateformeInstallation(ua, tactile))

  it('iPhone Safari : Partager (ou menu « … ») en bas, puis « Sur l’écran d’accueil »', () => {
    const { etapes, remarque } = instructions(UA.iphoneSafari)
    expect(etapes).toHaveLength(3)
    expect(etapes[0]?.texte).toContain('Partager (ou le menu « … »)')
    expect(etapes[0]?.texte).toContain('en bas')
    expect(etapes[1]?.texte).toContain('Sur l’écran d’accueil')
    expect(remarque).toBeNull()
  })

  it('iPad Safari : Partager en haut', () => {
    expect(instructions(UA.ipadSafariBureau, 5).etapes[0]?.texte).toContain('en haut')
  })

  it('iPhone Chrome/Firefox/Edge : Partager près de la barre d’adresse, mention d’iOS 16.4', () => {
    for (const ua of [UA.iphoneChrome, UA.iphoneFirefox, UA.iphoneEdge]) {
      const { etapes, remarque } = instructions(ua)
      expect(etapes[0]?.texte).toContain('près de la barre d’adresse ou dans le menu « … »')
      expect(etapes[1]?.texte).toContain('Sur l’écran d’accueil')
      expect(remarque).toContain('iOS 16.4')
    }
  })

  it('iOS ancien avec navigateur tiers ou vue intégrée : pas d’étapes, renvoi vers Safari', () => {
    for (const ua of [UA.iphoneChromeAncien, UA.iphoneInstagram]) {
      const { etapes, remarque } = instructions(ua)
      expect(etapes).toEqual([])
      expect(remarque).toContain('Safari')
    }
  })

  it('Android : menu du navigateur ; vue intégrée : renvoi vers Chrome', () => {
    const android = instructions(UA.androidChrome, 5)
    expect(android.etapes[0]?.texte).toContain('⋮')
    expect(instructions(UA.androidFirefox, 5).etapes[0]?.texte).toBe('Ouvrez le menu du navigateur')
    expect(android.etapes[1]?.texte).toContain('Installer l’application')
    expect(instructions(UA.androidFacebook, 5).remarque).toContain('Chrome')
  })

  it('ordinateur : Chrome/Edge (icône ou menu), Safari (Dock), Firefox (non pris en charge)', () => {
    const chrome = instructions(UA.desktopChrome)
    expect(chrome.etapes).toHaveLength(1)
    expect(chrome.etapes[0]?.texte).toContain('icône d’installation')
    expect(chrome.etapes[0]?.texte).toContain('« Installer »')
    expect(chrome.remarque).toContain('déjà installée')
    expect(chrome.remarque).toContain('navigation privée')
    expect(chrome.remarque).not.toContain('réessayez')
    expect(instructions(UA.desktopEdge).etapes).toHaveLength(1)
    expect(instructions(UA.desktopSafari).etapes[0]?.texte).toContain('Ajouter au Dock')
    const firefox = instructions(UA.desktopFirefox)
    expect(firefox.etapes).toEqual([])
    expect(firefox.remarque).toContain('ne propose pas l’installation')
    expect(firefox.remarque).toContain('Chrome ou Edge')
  })

  it('plateforme inconnue : message prudent, jamais vide', () => {
    const { etapes, remarque } = instructions('')
    expect(etapes).toEqual([])
    expect(remarque).toBeTruthy()
  })

  it('titre iOS selon l’appareil réel', () => {
    expect(libelleAppareilIos(detecterPlateformeInstallation(UA.iphoneSafari))).toBe('sur votre iPhone')
    expect(libelleAppareilIos(detecterPlateformeInstallation(UA.ipadSafariBureau, 5))).toBe('sur votre iPad')
  })
})
