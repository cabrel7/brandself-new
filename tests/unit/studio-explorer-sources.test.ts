// Explorer côté studio : contrat des écrans par lecture de source (aucun plugin Vue dans le projet Vitest).
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { actionsManquesExplorer, phraseCarteExplorer, valeurCourteExplorer } from '../../app/composables/useStudioExplorer'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lire = (chemin: string): string => readFileSync(path.join(RACINE, chemin), 'utf8')

const FICHIERS = [
  'app/pages/studio/explorer.vue',
  'app/components/studio/explorer/Etat.vue',
  'app/components/studio/explorer/ChoixMetier.vue',
  'app/components/studio/explorer/Avis.vue',
  'app/components/studio/explorer/Interrupteur.vue',
  'app/components/onboarding/CarteExplorer.vue',
]
const MOTS_INTERDITS = /\b(espace|bloc|module|widget|section)s?\b/i

function modele(source: string): string {
  return source.slice(source.indexOf('<template>'))
}

/** Texte visible d'un modèle : on retire les balises, attributs techniques et expressions. */
function textesVisibles(source: string): string {
  return modele(source)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\{\{[\s\S]*?\}\}/g, '')
    .replace(/<[^>]+>/g, '\n')
}

describe('Explorer studio : règles d’interface', () => {
  it('aucune case à cocher : un interrupteur BsSwitch branché sur la bascule serveur', () => {
    for (const fichier of FICHIERS) expect(lire(fichier)).not.toMatch(/type="checkbox"|<UCheckbox/)
    const interrupteur = lire('app/components/studio/explorer/Interrupteur.vue')
    expect(modele(interrupteur)).toContain('<BsSwitch')
    expect(interrupteur).toContain('label="Apparaître dans Explorer"')
    for (const fichier of ['app/pages/studio/explorer.vue', 'app/components/onboarding/CarteExplorer.vue']) {
      const source = lire(fichier)
      expect(source).toContain('<StudioExplorerInterrupteur')
      expect(source).toContain('@change="basculer"')
      expect(source).toContain(':actif="explorer.interrupteur"')
    }
  })

  it('aucun mot interdit dans les textes visibles', () => {
    for (const fichier of FICHIERS) expect(textesVisibles(lire(fichier))).not.toMatch(MOTS_INTERDITS)
  })

  it('aucune couleur en dur, aucun Lucide', () => {
    for (const fichier of FICHIERS) {
      const source = lire(fichier)
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/)
      expect(source).not.toMatch(/i-lucide/)
    }
  })

  it('titre uniforme « Explorer », un seul h1', () => {
    const page = lire('app/pages/studio/explorer.vue')
    expect(page.match(/<h1/g)).toHaveLength(1)
    expect(page).toMatch(/<h1[^>]*>\s*Explorer\s*<\/h1>/)
    expect(page).toContain('Explorer fait découvrir votre vitrine à ceux qui cherchent un professionnel.')
    expect(page).toContain("useSeoMeta({ title: 'Explorer' })")
    expect(page).not.toMatch(/<(em|i)>|italic/)
  })

  it('états chargement, erreur avec nouvel essai, et retour au studio', () => {
    const page = lire('app/pages/studio/explorer.vue')
    expect(page).toContain('enChargement')
    expect(page).toContain('enErreur')
    expect(page).toContain("label: 'Réessayer'")
    expect(page).toContain('<StudioRetour to="/studio"')
  })

  it('le métier est un champ combobox/listbox, clavier compris, cibles de 44 px', () => {
    const source = lire('app/components/studio/explorer/ChoixMetier.vue')
    expect(source).toContain('role="combobox"')
    expect(source).toContain('role="listbox"')
    expect(source).toContain('role="option"')
    expect(source).toContain('aria-activedescendant')
    for (const touche of ['ArrowDown', 'ArrowUp', 'Enter', 'Escape']) expect(source).toContain(`'${touche}'`)
    expect(source).toContain('resultat.chemin')
    expect(source).toContain('min-h-(--cible-tactile)')
    expect(source).toMatch(/<label :for="idChamp"/)
    expect(source).toContain('Facultatif.')
  })

  it('la carte de fin d’inscription ne touche ni au schéma ni aux étapes', () => {
    const carte = lire('app/components/onboarding/CarteExplorer.vue')
    // La phrase dépend de l'état réel : plus de promesse de visibilité écrite en dur sous un Switch qui peut être sur « non ».
    expect(carte).toContain('phraseCarteExplorer(etat)')
    expect(carte).not.toContain('est visible par ceux qui explorent')
    // La carte est l'information : elle marque l'avis comme vu, pour qu'il ne remplace pas la prochaine étape du studio.
    expect(carte).toContain('marquerAvisVu')
    expect(carte).toContain('explorer.value?.avisAVoir')
    const onboarding = lire('app/pages/onboarding.vue')
    expect(onboarding).toContain('<OnboardingCarteExplorer />')
    expect(onboarding).not.toContain('schemaOnboardingTerminer')
  })
})

describe('Explorer studio : phrase de la carte de fin d’inscription', () => {
  it('ne promet la visibilité que lorsque la vitrine est réellement visible', () => {
    expect(phraseCarteExplorer('visible')).toBe('Votre vitrine apparaît dans Explorer. Vous pouvez vous retirer quand vous voulez.')
    expect(phraseCarteExplorer('en_attente')).toBe('Votre vitrine apparaîtra dans Explorer dès qu’elle sera complète. Vous pouvez vous retirer quand vous voulez.')
    expect(phraseCarteExplorer('prevue')).toBe('Votre vitrine apparaîtra bientôt dans Explorer. Vous pouvez vous retirer quand vous voulez.')
    expect(phraseCarteExplorer('retiree')).toBe('Vous n’apparaissez pas dans Explorer. Vous pouvez changer d’avis quand vous voulez.')
    expect(phraseCarteExplorer('exclue')).toBe('Votre vitrine n’est pas disponible dans Explorer.')
    expect(phraseCarteExplorer(null)).toBe('')
  })

  it('n’affirme jamais « apparaît » pour une vitrine retirée, exclue ou en attente', () => {
    for (const etat of ['retiree', 'exclue', 'en_attente', 'prevue'] as const) {
      expect(phraseCarteExplorer(etat)).not.toMatch(/apparaît dans Explorer\./)
    }
  })
})

describe('Explorer studio : navigation et accueil', () => {
  it('/studio/explorer est un écran enfant', () => {
    const nav = lire('app/composables/useStudioNav.ts')
    const bloc = nav.slice(nav.indexOf('const ECRANS_ENFANTS'), nav.indexOf('const PREFIXES_ENFANTS'))
    expect(bloc).toContain("'/studio/explorer'")
  })

  it('un seul message à la fois : l’avis vient après la grâce et avant la prochaine étape', () => {
    const accueil = lire('app/pages/studio/index.vue')
    const modeleAccueil = modele(accueil)
    const grace = modeleAccueil.indexOf('<StudioAbonnementBandeau')
    const avis = modeleAccueil.indexOf('<StudioExplorerAvis')
    const etape = modeleAccueil.indexOf('<StudioProchaineEtape')
    expect(grace).toBeGreaterThan(-1)
    expect(avis).toBeGreaterThan(grace)
    expect(etape).toBeGreaterThan(avis)
    expect(modeleAccueil).toMatch(/<StudioExplorerAvis\s+v-else-if="avisAVoir && !blocage"/)
    // Sous l'erreur de publication, l'avis s'efface avec le reste de la chaîne.
    expect(modeleAccueil.indexOf('v-if="!messagePublication"')).toBeLessThan(avis)
  })

  it('l’avis propose « Gérer » vers /studio/explorer et « Compris »', () => {
    const avis = lire('app/components/studio/explorer/Avis.vue')
    expect(avis).toContain('Votre vitrine apparaît désormais dans Explorer.')
    expect(avis).toContain('Vous pouvez vous en retirer à tout moment.')
    expect(avis).toContain('label="Gérer"')
    expect(avis).toContain('to="/studio/explorer"')
    expect(avis).toContain('label="Compris"')
  })

  it('la liste de l’accueil a une ligne « Explorer »', () => {
    const accueil = lire('app/pages/studio/index.vue')
    expect(accueil).toContain("label: 'Explorer', to: '/studio/explorer'")
  })
})

describe('Explorer studio : manques', () => {
  it('le métier n’est jamais un manque affiché', () => {
    expect(lire('app/composables/useStudioExplorer.ts')).not.toMatch(/^\s*metier:/m)
  })

  it('chaque manque mène à son écran', () => {
    const actions = actionsManquesExplorer({
      manques: ['publication', 'photo', 'nom', 'accroche', 'service', 'lieu'],
      paysOuvert: true,
    })
    expect(actions.map((a) => a.to)).toEqual([
      '/studio', '/studio/profil', '/studio/profil', '/studio/profil', '/studio/services', '/studio/profil',
    ])
  })

  it('un pays non ouvert donne un message sobre, sans lien', () => {
    const [action] = actionsManquesExplorer({ manques: ['lieu'], paysOuvert: false })
    expect(action?.to).toBeNull()
    expect(action?.libelle).toContain('pays')
  })

  it('valeur courte de l’accueil', () => {
    expect(valeurCourteExplorer('visible')).toBe('Visible')
    expect(valeurCourteExplorer('retiree')).toBe('Non')
    expect(valeurCourteExplorer(null)).toBe('')
  })
})
