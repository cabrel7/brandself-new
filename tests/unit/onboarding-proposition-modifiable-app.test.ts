// Inscription, étape 3 : la personne modifie tout le contenu proposé par l'IA (accroche libre, présentation, services).
// Fonctions pures (`app/utils/onboarding.ts`) exécutées pour de vrai, corps vérifié par le VRAI schéma Zod ; l'interface
// est lue dans les sources (aucun plugin Vue dans le projet Vitest : un composant monofichier ne se monte pas ici).
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { PropositionOnboardingDTO } from '../../shared/dto'
import { DUREES_PROPOSEES } from '../../shared/ia'
import { schemaOnboardingProposition } from '../../shared/schemas/onboarding'
import { ACCROCHE_MAX } from '../../shared/vitrine'
import {
  corpsProposition,
  dureesDisponibles,
  servicesDepuisBrouillon,
  servicesDepuisProposition,
} from '../../app/utils/onboarding'

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lire = (chemin: string): string => readFileSync(path.join(RACINE, chemin), 'utf8')

const ETAPE = lire('app/components/onboarding/EtapeProposition.vue')
const CARTE = lire('app/components/onboarding/CarteService.vue')
const COMPOSABLE = lire('app/composables/useOnboarding.ts')
const PAGE = lire('app/pages/onboarding.vue')
const UTILS = lire('app/utils/onboarding.ts')

const PROPOSITION: PropositionOnboardingDTO = {
  accroches: ['Première accroche.', 'Deuxième accroche.', 'Troisième accroche.'],
  presentation: 'Une présentation.',
  services: [
    { titre: 'Séance découverte', description: 'Un premier échange pour faire le point.', type: 'rdv', dureeMin: 60, nbSeances: null },
    { titre: 'Accompagnement', description: 'Un suivi régulier sur plusieurs semaines.', type: 'accompagnement', dureeMin: 45, nbSeances: 6 },
    { titre: 'Projet sur mesure', description: 'Une prestation chiffrée selon votre besoin.', type: 'devis', dureeMin: null, nbSeances: null },
  ],
}

function modele(source: string): string {
  return source.slice(source.indexOf('<template>'))
}

describe('étape 3 modifiable : interface (sources)', () => {
  it('should offer a free text accroche field limited to ACCROCHE_MAX with a counter', () => {
    expect(ETAPE).toMatch(/<UInput[^>]*v-model="accroche"/s)
    expect(ETAPE).toMatch(/:maxlength="ACCROCHE_MAX"/)
    expect(ETAPE).toContain('accroche.length')
  })

  it('should keep the proposed accroches as radio buttons that overwrite the text, and say so', () => {
    const vue = modele(ETAPE)
    expect(vue).toMatch(/type="radio"/)
    expect(vue).toMatch(/:checked="accroche === texte"/)
    expect(vue).toMatch(/@change="accroche = texte"/)
    expect(vue).toContain('remplace ce texte')
  })

  it('should render each service as a collapsible row, collapsed by default, keyed by index', () => {
    expect(CARTE).toMatch(/aria-expanded/)
    expect(CARTE).toMatch(/aria-controls/)
    expect(CARTE).toMatch(/defineModel<boolean>\('ouvert', \{ default: false \}\)/)
    expect(CARTE).toMatch(/v-if="ouvert"/)
    expect(modele(ETAPE)).toMatch(/<OnboardingCarteService[^>]*:key="ligne\.index"/s)
    expect(modele(ETAPE)).not.toMatch(/:key="[^"]*titre/)
  })

  it('should put a USwitch in the header of each service, outside the unfolded panel', () => {
    const enTete = modele(CARTE).slice(0, modele(CARTE).indexOf('v-if="ouvert"'))
    expect(enTete).toContain('<USwitch')
  })

  it('should edit title, optional description and duration with the shared limits', () => {
    expect(CARTE).toMatch(/<UInput[^>]*:maxlength="SERVICE_TITRE_MAX"/s)
    expect(CARTE).toMatch(/<UTextarea[^>]*:maxlength="SERVICE_DESCRIPTION_MAX"/s)
    expect(CARTE).toContain('<USelect')
    expect(CARTE).toContain('dureesDisponibles')
    expect(CARTE).toContain('(facultative)')
  })

  it('should not show a duration for a service on quote', () => {
    expect(CARTE).toMatch(/<UFormField v-if="!sansDuree"[^>]*label="Durée"/)
    expect(CARTE).toContain('serviceSansDuree(props.propose)')
  })

  it('should disable the fields of a service whose switch is off', () => {
    expect(CARTE).toMatch(/desactiveChamps = computed\(\(\) => props\.desactive \|\| !service\.value\.actif\)/)
    const panneau = modele(CARTE).slice(modele(CARTE).indexOf('v-if="ouvert"'))
    expect(panneau.match(/:disabled="desactiveChamps"/g)).toHaveLength(3)
  })

  it('should never use a checkbox for a setting', () => {
    for (const source of [ETAPE, CARTE]) expect(modele(source)).not.toMatch(/type="checkbox"|<UCheckbox/)
  })

  it('should not offer price, type, add or remove for a service', () => {
    const vue = modele(CARTE).toLowerCase()
    for (const interdit of ['prix', 'tarif', 'supprimer', 'ajouter']) expect(vue).not.toContain(interdit)
  })

  it('should show a single error at a time and focus the first invalid field', () => {
    expect(ETAPE).toContain('erreurAffichee')
    expect(ETAPE).toContain('aria-invalid="true"')
    expect(ETAPE).toContain('defineExpose({ focusErreur })')
    expect(PAGE).toMatch(/etapeCourante\.value\?\.focusErreur\(\)/)
  })

  it('should use the new models in the page and no longer the old ones', () => {
    expect(PAGE).toMatch(/v-model:accroche="accroche"/)
    expect(PAGE).toMatch(/v-model:services="services"/)
    for (const source of [PAGE, ETAPE, COMPOSABLE]) {
      expect(source).not.toMatch(/accrocheIndex|accroche-index|servicesActifs|services-actifs/)
    }
  })

  it('should keep the visible texts free of forbidden words and colors hard-coded', () => {
    for (const source of [ETAPE, CARTE]) {
      const vue = modele(source)
      // Textes visibles : le contenu des balises et les attributs de libellé, pas les noms de balises.
      const visible = `${vue.replace(/<[^>]+>/g, ' ')} ${[...vue.matchAll(/(?:label|help|placeholder|aria-label)="([^"]*)"/g)].map((m) => m[1]).join(' ')}`
      expect(visible).not.toMatch(/\b(espace|bloc|module|widget|section)\b/i)
      expect(vue).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i)
      expect(vue).not.toMatch(/i-lucide/)
    }
  })

  it('should use Phosphor icons only', () => {
    for (const source of [ETAPE, CARTE]) {
      for (const [, nom] of source.matchAll(/name="(i-[a-z]+-[^"]+)"/g)) expect(nom).toMatch(/^i-ph-/)
    }
  })
})

describe('étape 3 modifiable : corps envoyé', () => {
  it('should build a body accepted by schemaOnboardingProposition from the untouched proposal', () => {
    const corps = corpsProposition(
      { accroche: PROPOSITION.accroches[0]!, presentation: PROPOSITION.presentation, services: servicesDepuisProposition(PROPOSITION) },
      PROPOSITION,
    )

    const resultat = schemaOnboardingProposition.safeParse(corps)

    expect(resultat.success).toBe(true)
    expect(corps.services).toHaveLength(PROPOSITION.services.length)
    expect(corps).not.toHaveProperty('accrocheIndex')
    expect(corps).not.toHaveProperty('servicesActifs')
  })

  it('should send an accroche rewritten by hand, trimmed, and an edited service', () => {
    const services = servicesDepuisProposition(PROPOSITION)
    services[0] = { titre: '  Bilan complet  ', description: '  Un bilan en une heure.  ', dureeMin: 90, actif: true }

    const corps = corpsProposition({ accroche: '  Mon accroche à moi.  ', presentation: '  Ma présentation.  ', services }, PROPOSITION)
    const resultat = schemaOnboardingProposition.parse(corps)

    expect(resultat.accroche).toBe('Mon accroche à moi.')
    expect(resultat.presentation).toBe('Ma présentation.')
    expect(resultat.services[0]).toEqual({ titre: 'Bilan complet', description: 'Un bilan en une heure.', dureeMin: 90, actif: true })
  })

  it('should accept an empty description (null on the server side)', () => {
    const services = servicesDepuisProposition(PROPOSITION)
    services[1] = { ...services[1]!, description: '' }

    const corps = corpsProposition({ accroche: 'A.', presentation: 'B.', services }, PROPOSITION)

    expect(corps.services[1]?.description).toBe('')
    expect(schemaOnboardingProposition.parse(corps).services[1]?.description).toBeNull()
  })

  it('should never send a duration for a service on quote', () => {
    const services = servicesDepuisProposition(PROPOSITION)
    services[2] = { ...services[2]!, dureeMin: 60 }

    const corps = corpsProposition({ accroche: 'A.', presentation: 'B.', services }, PROPOSITION)

    expect(corps.services[2]?.dureeMin).toBeNull()
  })

  it('should accept an empty title only for a disabled service', () => {
    const services = servicesDepuisProposition(PROPOSITION)
    services[0] = { ...services[0]!, titre: '   ', actif: false }
    const desactive = corpsProposition({ accroche: 'A.', presentation: 'B.', services }, PROPOSITION)
    services[0] = { ...services[0]!, actif: true }
    const actif = corpsProposition({ accroche: 'A.', presentation: 'B.', services }, PROPOSITION)

    expect(schemaOnboardingProposition.safeParse(desactive).success).toBe(true)
    expect(schemaOnboardingProposition.safeParse(actif).success).toBe(false)
  })

  it('should refuse an accroche longer than ACCROCHE_MAX (the field is limited the same way)', () => {
    const corps = corpsProposition(
      { accroche: 'a'.repeat(ACCROCHE_MAX + 1), presentation: 'B.', services: servicesDepuisProposition(PROPOSITION) },
      PROPOSITION,
    )

    expect(schemaOnboardingProposition.safeParse(corps).success).toBe(false)
  })
})

describe('étape 3 modifiable : valeurs de départ et reprise', () => {
  it('should start from the AI proposal, every service enabled, no duration for a quote', () => {
    const services = servicesDepuisProposition(PROPOSITION)

    expect(services.map((s) => s.titre)).toEqual(PROPOSITION.services.map((s) => s.titre))
    expect(services.every((s) => s.actif)).toBe(true)
    expect(services.map((s) => s.dureeMin)).toEqual([60, 45, null])
  })

  it('should refill the fields from a saved draft, including a free accroche', () => {
    const brouillon = {
      accroche: 'Une accroche libre, absente de la liste.',
      presentation: 'Présentation enregistrée.',
      services: [
        { titre: 'Mon service', description: null, dureeMin: 30, actif: false },
        { titre: 'Deuxième', description: 'Détail.', dureeMin: 120, actif: true },
      ],
    }

    const services = servicesDepuisBrouillon(PROPOSITION, brouillon)

    expect(services[0]).toEqual({ titre: 'Mon service', description: '', dureeMin: 30, actif: false })
    expect(services[1]).toEqual({ titre: 'Deuxième', description: 'Détail.', dureeMin: 120, actif: true })
    // Troisième service absent du brouillon : valeur de la proposition.
    expect(services[2]).toEqual(servicesDepuisProposition(PROPOSITION)[2])
    expect(PROPOSITION.accroches).not.toContain(brouillon.accroche)
  })

  it('should hydrate the accroche from the draft as is, without falling back to the first proposal', () => {
    expect(COMPOSABLE).toMatch(/accroche\.value = brouillon\.accroche/)
    expect(COMPOSABLE).not.toMatch(/accroches\.indexOf/)
    expect(COMPOSABLE).toMatch(/servicesDepuisBrouillon\(propose, brouillon\)/)
    expect(COMPOSABLE).toMatch(/servicesDepuisProposition\(propose\)/)
  })

  it('should keep a duration saved outside the proposed list selectable', () => {
    expect(dureesDisponibles(60)).toEqual([...DUREES_PROPOSEES])
    expect(dureesDisponibles(50)).toEqual([30, 45, 50, 60, 90, 120])
    expect(dureesDisponibles(null)).toEqual([...DUREES_PROPOSEES])
  })

  it('should map nested API errors on the service fields', () => {
    expect(COMPOSABLE).toMatch(/\^services\\\.\(\\d\+\)\\\.\(titre\|description\|dureeMin\)\$/)
    expect(UTILS).toContain('`services.${number}.${ChampServiceInscription}`')
  })
})
