import { describe, expect, it } from 'vitest'
import { SELECTEUR_AUTRE_MESSAGE, bandeauAffichable, nouvelleVersionActivee } from '../../app/utils/pwa-maj'

describe('message de mise à jour : quand une nouvelle version est prête', () => {
  it('toute première installation (aucun contrôleur à updatefound) : pas de message, même une fois activé', () => {
    for (const etat of ['installing', 'installed', 'activating', 'activated'] as const) {
      expect(nouvelleVersionActivee({ controleurAvantInstallation: false, etat }), etat).toBe(false)
    }
  })

  it('mise à jour d’un service worker qui contrôlait déjà la page : message une fois activé', () => {
    expect(nouvelleVersionActivee({ controleurAvantInstallation: true, etat: 'activated' })).toBe(true)
  })

  it('mise à jour encore en cours (installation, attente, activation) : pas encore de message', () => {
    for (const etat of ['parsed', 'installing', 'installed', 'activating'] as const) {
      expect(nouvelleVersionActivee({ controleurAvantInstallation: true, etat }), etat).toBe(false)
    }
  })

  it('worker devenu « redundant » (installation échouée ou remplacé) : rien, avec ou sans contrôleur', () => {
    expect(nouvelleVersionActivee({ controleurAvantInstallation: true, etat: 'redundant' })).toBe(false)
    expect(nouvelleVersionActivee({ controleurAvantInstallation: false, etat: 'redundant' })).toBe(false)
  })
})

describe('message de mise à jour : un seul message à la fois', () => {
  it('affiché seulement s’il y a une mise à jour et aucun autre message ouvert', () => {
    expect(bandeauAffichable({ miseAJourPrete: true, autreMessageOuvert: false })).toBe(true)
    expect(bandeauAffichable({ miseAJourPrete: true, autreMessageOuvert: true })).toBe(false)
    expect(bandeauAffichable({ miseAJourPrete: false, autreMessageOuvert: false })).toBe(false)
    expect(bandeauAffichable({ miseAJourPrete: false, autreMessageOuvert: true })).toBe(false)
  })

  it('le sélecteur couvre l’invite d’installation, les fenêtres et les alertes, mais pas le message de mise à jour (role="status")', () => {
    expect(SELECTEUR_AUTRE_MESSAGE).toContain('[data-pwa-install]')
    expect(SELECTEUR_AUTRE_MESSAGE).toContain('[role="dialog"]')
    expect(SELECTEUR_AUTRE_MESSAGE).toContain('[role="alert"]')
    expect(SELECTEUR_AUTRE_MESSAGE).not.toContain('status')
  })
})
