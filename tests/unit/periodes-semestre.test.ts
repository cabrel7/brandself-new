import { describe, expect, it } from 'vitest'
import { FRAIS_PAIEMENT, MOYENS_PAIEMENT } from '../../server/config/paiements'
import { PRIX_PLANS } from '../../server/config/plans'
import { construireInstantane } from '../../server/services/configuration/lecture'
import { calculerNouvelleEcheance } from '../../server/services/abonnements-regles'
import { decrirePaiement } from '../../server/services/paiements/fournisseurs'
import { construireOffre } from '../../server/services/paiements/offre'
import { PRIX_MAX_MINOR } from '../../shared/devises'
import { calculerMontants, prixPeriodes } from '../../shared/paiements-montants'
import { PERIODE_MISE_EN_AVANT, PERIODES_MOIS } from '../../shared/plans'
import { schemaPaiementInitier } from '../../shared/schemas/abonnement'
import { schemaCreerVersionPrix, schemaValeursPrix } from '../../shared/schemas/admin-versions'
import { libelleChoixPeriode, libellePeriode } from '../../app/utils/abonnement'
import { erreursPrix, formPrixDepuis, valeursPrixDepuis } from '../../app/utils/admin-versions'

// Période SEMESTRE (6 mois) : un critère par bloc. La grille « historique » (sans prix pour 6) reste valide : une période
// n'est offerte que si la version active a un prix pour elle.

const GRILLE_ANCIENNE = { XAF: { 1: 5_000, 3: 13_500, 12: 48_000 }, EUR: { 1: 800, 3: 2_200, 12: 7_700 }, USD: { 1: 900, 3: 2_500, 12: 8_600 } }
// Valeurs de TEST uniquement (le propriétaire n'a pas fixé de prix).
const GRILLE_AVEC_6 = {
  XAF: { ...GRILLE_ANCIENNE.XAF, 6: 26_000 },
  EUR: { ...GRILLE_ANCIENNE.EUR, 6: 4_200 },
  USD: { ...GRILLE_ANCIENNE.USD, 6: 4_700 },
}

describe('(1) liste des périodes', () => {
  it('should list 1, 3, 6 and 12 months in order, and keep 12 months highlighted', () => {
    expect([...PERIODES_MOIS]).toEqual([1, 3, 6, 12])
    expect(PERIODE_MISE_EN_AVANT).toBe(12)
  })
})

describe('(2) montant et identification d’un paiement de 6 mois', () => {
  it('should charge the grid price of the period as a whole number, never a float', () => {
    const { montant } = calculerMontants({ prixPlan: GRILLE_AVEC_6.XAF[6], tauxPb: 350, supporteur: 'client' })

    expect(Number.isInteger(montant)).toBe(true)
    expect(calculerMontants({ prixPlan: GRILLE_AVEC_6.XAF[6], tauxPb: 350, supporteur: 'marchand' }).montant).toBe(26_000)
  })

  it('should accept the period 6 in the payment request, and refuse 2, 5 and 7', () => {
    const base = { devise: 'XAF', moyen: 'kpay:MTN_MOMO_CMR', telephone: '653456789', prixAffiche: 26_000 }

    expect(schemaPaiementInitier.safeParse({ ...base, periodeMois: 6 }).success).toBe(true)
    for (const periodeMois of [2, 5, 7]) expect(schemaPaiementInitier.safeParse({ ...base, periodeMois }).success).toBe(false)
  })

  it('should tell 6 months from 3 and 12 in the description sent to each provider', () => {
    for (const fournisseur of ['kpay', 'mercypay'] as const) {
      const descriptions = [3, 6, 12].map((mois) => decrirePaiement(fournisseur, mois))
      expect(new Set(descriptions).size).toBe(3)
      expect(descriptions[1]).toContain('6')
    }
  })
})

describe('(3) fin d’abonnement : +6 mois calendaires', () => {
  const DOUALA = 'Africa/Douala'

  it('should add 6 calendar months from a midnight (Douala is UTC+1)', () => {
    // Minuit local du 4 novembre 2026 + 6 mois = minuit local du 4 mai 2027.
    expect(calculerNouvelleEcheance(new Date('2026-11-03T23:00:00.000Z'), 6, DOUALA).toISOString()).toBe('2027-05-03T23:00:00.000Z')
  })

  it('should clamp the end of the month (31 August + 6 months = 28 February) then round to the next local midnight', () => {
    expect(calculerNouvelleEcheance(new Date('2026-08-31T09:00:00.000Z'), 6, DOUALA).toISOString()).toBe('2027-02-28T23:00:00.000Z')
  })

  it('should clamp onto 29 February of a leap year', () => {
    expect(calculerNouvelleEcheance(new Date('2027-08-31T09:00:00.000Z'), 6, DOUALA).toISOString()).toBe('2028-02-29T23:00:00.000Z')
  })
})

describe('(4) offre : une période n’est proposée que si la version active a un prix pour elle', () => {
  const CONFIG = { moyens: MOYENS_PAIEMENT, frais: FRAIS_PAIEMENT, fournisseurs: ['kpay' as const], verrouille: false }
  const periodesDe = (prix: Parameters<typeof construireOffre>[1] extends infer C ? (C extends { prix?: infer P } ? P : never) : never) =>
    construireOffre('XAF', { ...CONFIG, prix }).devises[0]?.prix.map((p) => p.periodeMois)

  it('should keep a former grid without a price for 6 valid, and not offer 6', () => {
    expect(schemaValeursPrix.safeParse(GRILLE_ANCIENNE).success).toBe(true)
    expect(periodesDe(GRILLE_ANCIENNE)).toEqual([1, 3, 12])
  })

  it('should offer 6 once the grid has a price for it, between 3 and 12, with generic discount and monthly price', () => {
    expect(periodesDe(GRILLE_AVEC_6)).toEqual([1, 3, 6, 12])
    const semestre = prixPeriodes(GRILLE_AVEC_6.XAF).find((p) => p.periodeMois === 6)
    expect(semestre).toMatchObject({ montant: 26_000, montantParMois: 4_333, remisePct: 13, miseEnAvant: false })
  })

  it('should build the snapshot from a stored former version (no 6) and from a new one (with 6)', () => {
    const ligne = (valeurs: unknown) => ({ categorie: 'prix', cle: 'payant', valeurs, valideeLe: new Date('2026-12-01T00:00:00Z') })

    expect(construireInstantane([ligne(GRILLE_ANCIENNE)]).grille).toEqual(GRILLE_ANCIENNE)
    expect(construireInstantane([ligne(GRILLE_AVEC_6)]).grille).toEqual(GRILLE_AVEC_6)
  })

  it('should keep the grid of the code without a price for 6 (nothing invented)', () => {
    expect(PRIX_PLANS.payant.XAF).not.toHaveProperty('6')
  })
})

describe('(5) validation Zod des prix admin', () => {
  const corps = (xaf6: unknown) => ({ cle: 'payant', valeurs: { ...GRILLE_AVEC_6, XAF: { ...GRILLE_AVEC_6.XAF, 6: xaf6 } }, motif: 'Ajout du semestre' })

  it('should accept a whole positive price for 6 months', () => {
    expect(schemaCreerVersionPrix.safeParse(corps(26_000)).success).toBe(true)
  })

  it.each([49.5, 0, -1, '26000', null, PRIX_MAX_MINOR + 1])('should refuse the price %j for 6 months', (valeur) => {
    expect(schemaCreerVersionPrix.safeParse(corps(valeur)).success).toBe(false)
  })

  it('should still require 1, 3 and 12 months', () => {
    const { 12: _douze, ...sans12 } = GRILLE_AVEC_6.XAF
    expect(schemaValeursPrix.safeParse({ ...GRILLE_AVEC_6, XAF: sans12 }).success).toBe(false)
  })

  it('should refuse any period outside the list (2 months)', () => {
    expect(schemaValeursPrix.safeParse({ ...GRILLE_AVEC_6, XAF: { ...GRILLE_AVEC_6.XAF, 2: 9_000 } }).success).toBe(false)
  })

  it('should let the admin form leave 6 months empty (omitted) but refuse a wrong amount', () => {
    const vide = formPrixDepuis(GRILLE_ANCIENNE)
    expect(erreursPrix(vide)).toEqual({})
    expect(valeursPrixDepuis(vide)).toEqual(GRILLE_ANCIENNE)
    expect(valeursPrixDepuis(formPrixDepuis(GRILLE_AVEC_6))).toEqual(GRILLE_AVEC_6)
    const faux = formPrixDepuis(GRILLE_AVEC_6)
    faux.XAF!['6'] = 'abc'
    expect(erreursPrix(faux)['XAF.6']).toBeDefined()
  })
})

describe('(6) libellés', () => {
  it('should name the semester in the selector label and keep the plain duration elsewhere', () => {
    expect(libelleChoixPeriode(6)).toMatch(/semestre/i)
    expect(libelleChoixPeriode(6)).toMatch(/^6 mois/)
    expect(libelleChoixPeriode(1)).toBe('1 mois')
    expect(libelleChoixPeriode(3)).toMatch(/^3 mois.*trimestre/i)
    expect(libelleChoixPeriode(12)).toMatch(/^12 mois.*ann/i)
    expect(libellePeriode(6)).toBe('6 mois')
  })
})
