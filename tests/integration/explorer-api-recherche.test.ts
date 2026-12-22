import { beforeEach, describe, expect, it } from 'vitest'
import { EXPLORER_LIMITE_PAR_MINUTE } from '../../shared/explorer'
import type { RechercheDTO } from '../../shared/dto/explorer'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'

beforeEach(viderCompteurs)

async function chercher(q: string, extra: Record<string, string> = {}) {
  return appelerExplorer('recherche', {}, { q, ...extra })
}
const noms = (r: { corps: unknown }): string[] => (r.corps as RechercheDTO).resultats.map((c) => c.username)

describe('API Explorer : recherche', () => {
  it('should find a cardiologist from the synonym « cardio », and propose the matching category', async () => {
    const card = await creerVitrineExplorable({ username: 'pro-cardio' })
    await creerVitrineExplorable({ username: 'pro-nutri', metierId: 'cat-nutritionniste', metier: 'Nutritionniste', accroche: 'Mangez mieux.' })
    await viderCompteurs()
    const reponse = await chercher('cardio')
    expect(reponse.status).toBe(200)
    expect(noms(reponse)).toEqual([card.username])
    expect((reponse.corps as RechercheDTO).categories).toEqual(expect.arrayContaining([{ slug: 'cardiologue', libelle: 'Cardiologue' }]))
    expect(reponse.corps).toMatchObject({ total: 1, page: 1, pages: 1 })
  })

  it('should find a vitrine by an exact synonym of another wording (« médecin du cœur »), also through its descendants', async () => {
    const card = await creerVitrineExplorable({ username: 'pro-coeur', metier: 'Spécialiste' })
    expect(noms(await chercher('medecin du coeur'))).toEqual([card.username])
    // « santé » est un domaine : ses descendants (cardiologue) sont retrouvés.
    expect(noms(await chercher('sante'))).toEqual([card.username])
  })

  it('should find « yaounde » without accent for a vitrine located in Yaoundé, and ignore case', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-yde', ville: 'Yaoundé', villeId: 'ville-cm-yaounde' })
    await creerVitrineExplorable({ username: 'pro-dla' })
    expect(noms(await chercher('yaounde'))).toEqual([v.username])
    expect(noms(await chercher('YAOUNDÉ'))).toEqual([v.username])
  })

  it('should find by name, by tagline word, and require every word of the query', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-nom', prenom: 'Amadou', nom: 'Diallo', accroche: 'Spécialiste des coeurs fragiles.' })
    await creerVitrineExplorable({ username: 'pro-autre', prenom: 'Amadou', nom: 'Sow' })
    expect(noms(await chercher('diallo'))).toEqual([v.username])
    expect(noms(await chercher('amadou fragiles'))).toEqual([v.username])
    expect(noms(await chercher('amadou introuvable'))).toEqual([])
  })

  it('should filter by category, country and city', async () => {
    const dla = await creerVitrineExplorable({ username: 'pro-dla' })
    const abj = await creerVitrineExplorable({ username: 'pro-abj', pays: 'CI', ville: 'Abidjan', villeId: 'ville-ci-abidjan' })
    const nut = await creerVitrineExplorable({ username: 'pro-nut', metierId: 'cat-nutritionniste', metier: 'Nutritionniste', accroche: 'Cardio-training et repas.' })
    expect(noms(await chercher('cardio'))).toEqual(expect.arrayContaining([dla.username, abj.username, nut.username]))
    expect(noms(await chercher('cardio', { pays: 'ci' }))).toEqual([abj.username])
    expect(noms(await chercher('cardio', { pays: 'cm', ville: 'douala' })).sort()).toEqual([dla.username, nut.username].sort())
    expect(noms(await chercher('cardio', { categorie: 'nutrition' }))).toEqual([nut.username])
    expect(noms(await chercher('cardio', { categorie: 'inconnue' }))).toEqual([])
  })

  it('should never show a hidden vitrine nor a paid ranking: the order is the daily rotation, identical on two calls', async () => {
    for (let i = 0; i < 6; i++) await creerVitrineExplorable({ username: `pro-r${i}` })
    await creerVitrineExplorable({ username: 'pro-cache', photo: false })
    const a = noms(await chercher('cardiologue'))
    const b = noms(await chercher('cardiologue'))
    expect(a).toHaveLength(6)
    expect(a).not.toContain('pro-cache')
    expect(b).toEqual(a)
  })

  it('should answer 422 RECHERCHE_INVALIDE for a too short, empty, too long query, or a page out of range', async () => {
    expect(await chercher('a')).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
    expect(await chercher('   ')).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
    expect(await chercher('x'.repeat(81))).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
    expect(await appelerExplorer('recherche')).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
    expect(await chercher('cardio', { page: '21' })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
    expect(await chercher('cardio', { page: '0' })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
    expect(await chercher('cardio', { pays: 'france' })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
    expect((await chercher('cardio', { page: '20' })).status).toBe(200)
  })

  it('should take quotes, percent, underscore and backslash literally, without any SQL error', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-lit', accroche: 'Remise de 100% sur le total' })
    await creerVitrineExplorable({ username: 'pro-lit2', accroche: 'Remise de 100 sur le total' })
    for (const q of ['%_\'', '%%', '__', '\\\\', '\\%', '\'; DROP TABLE vitrines; --', 'a%', '100%', 'sur_le']) {
      const reponse = await chercher(q)
      expect(reponse.status, q).toBe(200)
    }
    expect(noms(await chercher('100%'))).toEqual([v.username])
    expect(noms(await chercher('%%'))).toEqual([])
    expect(noms(await chercher('sur_le'))).toEqual([])
    expect(noms(await chercher('\'; DROP TABLE vitrines; --'))).toEqual([])
    // Les deux vitrines sont des cardiologues : la recherche saine les retrouve toutes les deux, preuve que rien n'a été altéré.
    expect(noms(await chercher('cardiologue')).sort()).toEqual(['pro-lit', 'pro-lit2'])
  })

  it('should answer 429 from the 61st request of a real address (all public routes share it), and 200 up to the limit', async () => {
    const ip = { ip: '203.0.113.9' }
    for (let i = 0; i < EXPLORER_LIMITE_PAR_MINUTE; i++) expect((await appelerExplorer('recherche', {}, { q: 'cardio' }, ip)).status).toBe(200)
    const trop = await appelerExplorer('recherche', {}, { q: 'cardio' }, ip)
    expect(trop.status).toBe(429)
    expect(trop.code).toBe('TROP_DE_REQUETES')
    expect(Number(trop.entetes['retry-after'])).toBeGreaterThan(0)
    expect((await appelerExplorer('accueil', {}, {}, ip)).status).toBe(429)
    // Une autre adresse n'est pas touchée.
    expect((await appelerExplorer('accueil', {}, {}, { ip: '203.0.113.10' })).status).toBe(200)
  })

  it('should not let a forged X-Forwarded-For lift the limit of a real (non loopback) address', async () => {
    const ip = '203.0.113.20'
    for (let i = 0; i < EXPLORER_LIMITE_PAR_MINUTE; i++) {
      expect((await appelerExplorer('accueil', {}, {}, { ip, entetes: { 'x-forwarded-for': `198.51.100.${i + 1}` } })).status).toBe(200)
    }
    expect((await appelerExplorer('accueil', {}, {}, { ip, entetes: { 'x-forwarded-for': '198.51.100.250' } })).status).toBe(429)
  })

  it('should never limit server-side rendering calls (internal Nitro fetch: socket without address), even with a forged header', async () => {
    for (let i = 0; i < EXPLORER_LIMITE_PAR_MINUTE * 2; i++) {
      const reponse = await appelerExplorer('accueil', {}, {}, i % 2 === 0 ? {} : { entetes: { 'x-forwarded-for': '203.0.113.77' } })
      expect(reponse.status, `appel ${i + 1}`).toBe(200)
    }
    // Et la limite des visiteurs n'a pas été consommée par ces appels internes.
    expect((await appelerExplorer('accueil', {}, {}, { ip: '203.0.113.9' })).status).toBe(200)
  })
})
