import { describe, expect, it } from 'vitest'
import type { StudioExplorerDTO } from '../../shared/dto/explorer'
import { etatStudioExplorer } from '../../shared/explorer'

// Explorer, studio : l'état affiché au professionnel est déduit des SEULS champs de `StudioExplorerDTO` (fonction pure, sans horloge de
// l'appelant : « dans le futur » se lit sur `ouvertLe` par rapport à l'instant courant). Ordre de décision : exclue, visible, prévue, en attente, retirée.
//   - `exclue`     : une exclusion est posée (elle l'emporte sur tout, même un interrupteur à « oui »).
//   - `visible`    : la vitrine est visible dans Explorer en ce moment.
//   - `prevue`     : interrupteur à « oui » et apparition datée dans le FUTUR.
//   - `en_attente` : interrupteur à « oui », mais pas visible (il manque quelque chose : voir `manques`).
//   - `retiree`    : interrupteur à « non ». Le DTO n'a pas de `choisiLe` : « retirée par le professionnel » et « jamais ouverte » ne se
//                    distinguent pas, ils partagent cet état (décision de contrat à trancher par l'architecte).

const HEURE_MS = 3_600_000
const iso = (decalageMs: number): string => new Date(Date.now() + decalageMs).toISOString()

const BASE: StudioExplorerDTO = {
  interrupteur: true,
  visible: true,
  ouvertLe: iso(-HEURE_MS),
  exclusion: null,
  manques: [],
  metier: { id: 'cat-cardiologue', libelle: 'Cardiologue', chemin: 'Santé › Médecine › Cardiologue' },
  villeReconnue: 'Douala',
  paysOuvert: true,
  avisAVoir: false,
}

describe('etatStudioExplorer', () => {
  it('should answer « visible » when the vitrine is visible in Explorer now', () => {
    expect(etatStudioExplorer(BASE)).toBe('visible')
  })

  it('should answer « exclue » when an exclusion is set, before any other state', () => {
    expect(etatStudioExplorer({ ...BASE, exclusion: { motif: 'Contenu trompeur' } })).toBe('exclue')
    expect(etatStudioExplorer({ ...BASE, exclusion: { motif: 'Contenu trompeur' }, interrupteur: false, visible: false, ouvertLe: null })).toBe('exclue')
    expect(etatStudioExplorer({ ...BASE, exclusion: { motif: 'Contenu trompeur' }, visible: false, ouvertLe: iso(HEURE_MS) })).toBe('exclue')
  })

  it('should answer « en_attente » when the switch is on but the vitrine is not visible (something is missing)', () => {
    expect(etatStudioExplorer({ ...BASE, visible: false, manques: ['service'] })).toBe('en_attente')
    expect(etatStudioExplorer({ ...BASE, visible: false, manques: ['photo', 'accroche', 'lieu'] })).toBe('en_attente')
  })

  it('should answer « prevue » when the switch is on and the appearance is dated in the future', () => {
    expect(etatStudioExplorer({ ...BASE, visible: false, ouvertLe: iso(2 * HEURE_MS) })).toBe('prevue')
    // La date future l'emporte sur « en attente » : l'apparition est déjà planifiée, même s'il manque encore un élément.
    expect(etatStudioExplorer({ ...BASE, visible: false, ouvertLe: iso(2 * HEURE_MS), manques: ['service'] })).toBe('prevue')
  })

  it('should answer « retiree » when the switch is off, whatever the missing items or the notice', () => {
    expect(etatStudioExplorer({ ...BASE, interrupteur: false, visible: false, ouvertLe: null })).toBe('retiree')
    expect(etatStudioExplorer({ ...BASE, interrupteur: false, visible: false, ouvertLe: null, manques: ['service', 'photo'] })).toBe('retiree')
    expect(etatStudioExplorer({ ...BASE, interrupteur: false, visible: false, ouvertLe: null, avisAVoir: true })).toBe('retiree')
  })

  it('should not read a future date as « prevue » when the switch is off', () => {
    expect(etatStudioExplorer({ ...BASE, interrupteur: false, visible: false, ouvertLe: iso(2 * HEURE_MS) })).toBe('retiree')
  })

  it('should not read a past date as « prevue »: a visible vitrine with an old opening date is « visible »', () => {
    expect(etatStudioExplorer({ ...BASE, ouvertLe: iso(-30 * 24 * HEURE_MS) })).toBe('visible')
  })
})
