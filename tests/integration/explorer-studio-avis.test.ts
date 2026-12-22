import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { vitrines } from '../../shared/db/schema'
import type { StudioExplorerDTO } from '../../shared/dto/explorer'
import { installerIdentiteDeTest, instantane, retirerIdentiteDeTest } from './support/acces-comptes'
import { viderCompteurs } from './explorer-api-support'
import { appelerStudio, attendre, creerCompteExplorer, ligneVitrine, MS_PAR_JOUR, TOLERANCE_MS } from './explorer-studio-support'
import type { CompteStudio } from './explorer-studio-support'

// Explorer, studio : l'avis « votre vitrine apparaît dans Explorer ». Il est à voir tant que la vitrine est ouverte SANS que le professionnel
// ait décidé (`explorer_choisi_le` NULL) ni vu l'avis (`explorer_avis_vu_le` NULL), et qu'elle n'est pas exclue. Aucun e-mail, aucun délai :
// `explorer_prevenu_le` n'intervient plus. Toute décision (interrupteur) ferme aussi l'avis.

beforeAll(installerIdentiteDeTest)
afterAll(retirerIdentiteDeTest)
beforeEach(viderCompteurs)

async function avisAVoir(compte: CompteStudio): Promise<boolean> {
  const reponse = await appelerStudio(compte, 'GET', 'explorer')
  expect(reponse.status, `GET /api/studio/explorer : ${reponse.code ?? ''}`).toBe(200)
  return (reponse.corps as { explorer: StudioExplorerDTO }).explorer.avisAVoir
}

async function marquerVu(compte: CompteStudio) {
  return appelerStudio(compte, 'POST', 'explorer/avis-vu', { corps: {} })
}

describe('avisAVoir : quand l’avis est-il à montrer', () => {
  it('should be true for a vitrine open by default, whose owner neither decided nor saw the notice, even if a notice date is set (I16, D4)', async () => {
    const compte = await creerCompteExplorer()
    expect(await avisAVoir(compte)).toBe(true)

    await db.update(vitrines).set({ explorerPrevenuLe: new Date(Date.now() - 30 * MS_PAR_JOUR) }).where(eq(vitrines.id, compte.vitrine.id))

    expect(await avisAVoir(compte)).toBe(true)
  })

  it.each([
    ['jamais ouverte', { ouvertLe: null }],
    ['exclue par l’administration', { excluLe: new Date(Date.now() - 60_000) }],
  ])('should be false for a vitrine %s (I16, D4)', async (_nom, options) => {
    const compte = await creerCompteExplorer(options)

    expect(await avisAVoir(compte)).toBe(false)
  })

  it('should be false once the owner decided, in either direction (I16, D4)', async () => {
    const oui = await creerCompteExplorer()
    const non = await creerCompteExplorer()
    await db.update(vitrines).set({ explorerChoisiLe: new Date(Date.now() - 1000) }).where(eq(vitrines.id, oui.vitrine.id))
    await appelerStudio(non, 'PUT', 'explorer', { corps: { actif: false } })

    expect(await avisAVoir(oui)).toBe(false)
    expect(await avisAVoir(non)).toBe(false)
  })

  it('should be closed by the decision itself: PUT {actif:true} on a vitrine whose notice was not seen (I16)', async () => {
    const compte = await creerCompteExplorer()
    expect(await avisAVoir(compte)).toBe(true)

    await appelerStudio(compte, 'PUT', 'explorer', { corps: { actif: true } })

    expect(await avisAVoir(compte)).toBe(false)
  })
})

describe('POST /api/studio/explorer/avis-vu : « j’ai vu l’avis »', () => {
  it('should close the notice and record the date, answering the new state (I16)', async () => {
    const compte = await creerCompteExplorer()
    const avant = Date.now()

    const reponse = await marquerVu(compte)

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(reponse.status).toBe(200)
    expect(reponse.entetes.cacheControl).toBe('no-store')
    expect(reponse.corps).toMatchObject({ explorer: { avisAVoir: false, interrupteur: true, visible: true } })
    expect(ligne.explorerAvisVuLe).toBeInstanceOf(Date)
    expect(ligne.explorerAvisVuLe!.getTime()).toBeGreaterThanOrEqual(avant - TOLERANCE_MS)
    expect(ligne.explorerAvisVuLe!.getTime()).toBeLessThanOrEqual(Date.now() + TOLERANCE_MS)
    // Voir l'avis n'est PAS une décision : la vitrine reste ouverte par défaut, le choix reste « non décidé ».
    expect(ligne.explorerChoisiLe).toBeNull()
    expect(ligne.explorerOuvertLe).toBeInstanceOf(Date)
    expect(await avisAVoir(compte)).toBe(false)
  })

  it('should be idempotent: two calls answer two 200 and the second does not move the recorded date (I16)', async () => {
    const compte = await creerCompteExplorer()
    const premiere = await marquerVu(compte)
    const posee = (await ligneVitrine(compte.vitrine.id)).explorerAvisVuLe
    await attendre(50)

    const seconde = await marquerVu(compte)

    expect(premiere.status).toBe(200)
    expect(seconde.status).toBe(200)
    expect((await ligneVitrine(compte.vitrine.id)).explorerAvisVuLe?.getTime()).toBe(posee?.getTime())
  })

  it('should answer 200 without any effect for an account with no notice to see (I16)', async () => {
    const compte = await creerCompteExplorer({ ouvertLe: null })
    const avant = await instantane(vitrines, compte.vitrine.id)

    const reponse = await marquerVu(compte)

    expect(reponse.status).toBe(200)
    expect(reponse.corps).toMatchObject({ explorer: { avisAVoir: false, interrupteur: false } })
    expect(await instantane(vitrines, compte.vitrine.id)).toEqual(avant)
  })

  it.each([
    ['une donnée quelconque', { x: 1 }],
    ['une tentative de décision', { actif: false }],
    ['une tentative d’écrire la date', { explorerAvisVuLe: '2020-01-01T00:00:00.000Z' }],
  ])('should answer 400 VALIDATION for a non-empty body (%s) and modify nothing (I16)', async (_nom, corps) => {
    const compte = await creerCompteExplorer()
    const avant = await instantane(vitrines, compte.vitrine.id)

    const reponse = await appelerStudio(compte, 'POST', 'explorer/avis-vu', { corps })

    expect(reponse.status).toBe(400)
    expect(reponse.code).toBe('VALIDATION')
    expect(await instantane(vitrines, compte.vitrine.id)).toEqual(avant)
  })

  it('should only ever close the notice of the vitrine of the session (I10)', async () => {
    const a = await creerCompteExplorer()
    const b = await creerCompteExplorer()

    await marquerVu(a)

    expect((await ligneVitrine(a.vitrine.id)).explorerAvisVuLe).toBeInstanceOf(Date)
    expect((await ligneVitrine(b.vitrine.id)).explorerAvisVuLe).toBeNull()
    expect(await avisAVoir(b)).toBe(true)
  })
})
