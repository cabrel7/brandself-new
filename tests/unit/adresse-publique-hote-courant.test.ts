// Adresse publique d'une vitrine : l'hôte affiché, copié et encodé dans le QR code / les liens de partage est
// celui du serveur courant (jesuis.pro en production, jesuis.komerce.store en test), jamais un domaine en dur.
// Les auto-imports Nuxt sont doublés par `vue` ; `useAdressePublique` et `usePartageVitrine` sont les VRAIS modules.
import { computed, ref, toValue } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAdressePublique } from '../../app/composables/useAdressePublique'
import { usePartageVitrine } from '../../app/composables/usePartageVitrine'

const HOTE_TEST = 'jesuis.komerce.store'
const ORIGINE_TEST = `https://${HOTE_TEST}`
const HOTE_PROD = 'jesuis.pro'
const HOTE_LOCAL = 'localhost:3000'

function servirDepuis(origin: string): void {
  vi.stubGlobal('useRequestURL', () => new URL(origin))
}

describe('useAdressePublique', () => {
  beforeEach(() => {
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('toValue', toValue)
  })
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    [ORIGINE_TEST, HOTE_TEST],
    [`https://${HOTE_PROD}`, HOTE_PROD],
    [`http://${HOTE_LOCAL}`, HOTE_LOCAL],
  ])('sur %s : adresse affichée sans protocole, adresse complète avec le protocole du serveur', (origine, hote) => {
    servirDepuis(origine)
    const { hote: hoteCourant, affichee, complete } = useAdressePublique('dr-cabrel')
    expect(hoteCourant).toBe(hote)
    expect(affichee.value).toBe(`${hote}/dr-cabrel`)
    expect(complete.value).toBe(`${origine}/dr-cabrel`)
  })

  it('suit le username réactif (champ en cours de saisie)', () => {
    servirDepuis(ORIGINE_TEST)
    const username = ref('dr')
    const { affichee } = useAdressePublique(username)
    username.value = 'dr-cabrel'
    expect(affichee.value).toBe(`${HOTE_TEST}/dr-cabrel`)
  })

  it('username vide ou absent : seulement l\'hôte et la barre (préfixe du champ d\'adresse)', () => {
    servirDepuis(ORIGINE_TEST)
    expect(useAdressePublique(null).affichee.value).toBe(`${HOTE_TEST}/`)
    expect(useAdressePublique('').hote).toBe(HOTE_TEST)
  })
})

describe('usePartageVitrine : l\'adresse partagée (lien, message, QR) vient de l\'hôte courant', () => {
  const vitrine = ref<{ username: string; prenom: string; metier: string } | null>(null)

  beforeEach(() => {
    vitrine.value = { username: 'dr-cabrel', prenom: 'Cabrel', metier: 'Cardiologue' }
    vi.stubGlobal('computed', computed)
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('toValue', toValue)
    vi.stubGlobal('nextTick', async () => {})
    vi.stubGlobal('useStudioVitrine', () => ({ vitrine }))
    vi.stubGlobal('useAdressePublique', useAdressePublique)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sur l\'environnement de test : adresse et URL pointent vers jesuis.komerce.store', () => {
    servirDepuis(ORIGINE_TEST)
    const { adresse, url, message, lienLinkedin, lienWhatsapp } = usePartageVitrine()
    expect(adresse.value).toBe(`${HOTE_TEST}/dr-cabrel`)
    expect(url.value).toBe(`${ORIGINE_TEST}/dr-cabrel`)
    expect(message.value).toContain(`${ORIGINE_TEST}/dr-cabrel`)
    expect(message.value).not.toContain(HOTE_PROD)
    expect(decodeURIComponent(lienLinkedin.value ?? '')).toContain(`${ORIGINE_TEST}/dr-cabrel`)
    expect(decodeURIComponent(lienWhatsapp.value ?? '')).toContain(`${ORIGINE_TEST}/dr-cabrel`)
  })

  it('en production : jesuis.pro', () => {
    servirDepuis(`https://${HOTE_PROD}`)
    expect(usePartageVitrine().url.value).toBe(`https://${HOTE_PROD}/dr-cabrel`)
  })

  it('vitrine non chargée : adresse, URL et message restent vides (partage désactivé)', () => {
    servirDepuis(ORIGINE_TEST)
    vitrine.value = null
    const { adresse, url, pret } = usePartageVitrine()
    expect(adresse.value).toBe('')
    expect(url.value).toBe('')
    expect(pret.value).toBe(false)
  })
})
