import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TarifsDTO } from '../../../shared/dto/abonnement'
import { ouvrirAdmin, preparerSuiteAdmin } from '../support/admin'
import { DELAI_CACHE_MS, activer, brouillon, creerBrouillon, grillePrix, preparerConfigurationA5, versionActive } from '../support/admin-a5'
import type { AdminA5 } from '../support/admin-a5'
import { NOW, appliquer, compter, corpsPour, initier, lireAbonnement, lirePaiement, routeTarifs } from '../support/abonnements'
import { createUser } from '../support/fabriques'
import { rejet } from '../support/erreurs'
import { appeler, evenement } from '../support/notifications'

// Période SEMESTRE (6 mois), contre la VRAIE base : la grille seedée (0032) n'a PAS de prix pour 6 et reste valide ; une
// version créée avec un prix pour 6 est persistée, relue, offerte, encaissée et prolonge de 6 mois civils.
// Les montants ci-dessous sont des valeurs de TEST (le propriétaire n'a fixé aucun prix).

const suite = preparerSuiteAdmin()
preparerConfigurationA5()
let connecte: AdminA5

const PRIX_XAF_6 = 26_000
const PRIX_EUR_6 = 4_200
const PRIX_USD_6 = 4_700

beforeEach(async () => {
  const { admin, cookie } = await ouvrirAdmin(suite.auth())
  connecte = { admin, cookie }
})

function grilleAvec6() {
  const grille = grillePrix()
  return {
    XAF: { ...grille.XAF, 6: PRIX_XAF_6 },
    EUR: { ...grille.EUR, 6: PRIX_EUR_6 },
    USD: { ...grille.USD, 6: PRIX_USD_6 },
  }
}

async function periodesOffertes(): Promise<number[]> {
  const { default: handler } = await routeTarifs()
  const reponse = await appeler(handler, evenement({ chemin: '/api/public/tarifs', ip: '198.51.100.21' }))
  const dto = reponse.corps as TarifsDTO
  return dto.offre.devises.find((d) => d.devise === 'XAF')?.prix.map((p) => p.periodeMois) ?? []
}

describe('grille seedée sans prix pour 6 mois : valide, la période n’est pas offerte', () => {
  it('should offer 1, 3 and 12 months only and refuse a 6 months payment with no row created', async () => {
    const user = await createUser()
    const seed = await versionActive('prix', 'payant')

    const refuse = await rejet(initier(user.id, { periodeMois: 6, prixAffiche: PRIX_XAF_6 }))

    expect((seed.valeurs as { XAF: Record<string, number> }).XAF).not.toHaveProperty('6')
    expect(await periodesOffertes()).toEqual([1, 3, 12])
    expect(refuse).toMatchObject({ status: 422 })
    expect(await compter('paiements')).toBe(0)
  })
})

describe('version de prix avec un prix pour 6 mois', () => {
  it('should store the price of 6 months in the new version and keep the former version unchanged', async () => {
    const ancienne = await versionActive('prix', 'payant')

    const id = await brouillon(connecte, 'prix', 'payant', grilleAvec6())
    const reponse = await activer(connecte, 'prix', id)
    const active = await versionActive('prix', 'payant')

    expect(reponse.status).toBe(200)
    expect(active.id).toBe(id)
    expect((active.valeurs as { XAF: Record<string, number> }).XAF[6]).toBe(PRIX_XAF_6)
    expect(ancienne.id).not.toBe(id)
    expect((ancienne.valeurs as { XAF: Record<string, number> }).XAF).not.toHaveProperty('6')
  })

  it('should refuse a float or a negative price for 6 months with 422 VALIDATION and create no version', async () => {
    const avant = await versionActive('prix', 'payant')
    for (const invalide of [25_999.5, -1, 0]) {
      const grille = grilleAvec6()
      const reponse = await creerBrouillon(connecte, 'prix', 'payant', { ...grille, XAF: { ...grille.XAF, 6: invalide } })
      expect(reponse).toMatchObject({ status: 422, code: 'VALIDATION' })
    }

    expect((await versionActive('prix', 'payant')).id).toBe(avant.id)
  })

  it('should offer 6 months, charge the grid price, record the period and extend the subscription by 6 calendar months', async () => {
    const id = await brouillon(connecte, 'prix', 'payant', grilleAvec6())
    await activer(connecte, 'prix', id)
    await vi.waitFor(async () => { expect(await periodesOffertes()).toEqual([1, 3, 6, 12]) }, { timeout: DELAI_CACHE_MS, interval: 400 })
    const user = await createUser()

    const paiement = await initier(user.id, { periodeMois: 6, prixAffiche: PRIX_XAF_6 }, NOW)
    const webhook = await appliquer(corpsPour(paiement))

    expect(paiement).toMatchObject({ periodeMois: 6, montantPlan: PRIX_XAF_6, montant: PRIX_XAF_6, statut: 'en_attente' })
    expect(Number.isInteger(paiement.montant)).toBe(true)
    expect(webhook).toMatchObject({ traitement: 'applique', paiementId: paiement.id })
    const abonnement = await lireAbonnement(user.id)
    const lu = await lirePaiement(paiement.id)
    expect(lu.abonnementExpireApres?.getTime()).toBe(abonnement?.expireLe.getTime())
    // NOW = 2026-11-03 14:00 locale : +6 mois civils = 2027-05-03 14:00, arrondi au minuit local suivant (UTC+1).
    expect(abonnement?.expireLe.toISOString()).toBe('2027-05-03T23:00:00.000Z')
  }, 40_000)
})
