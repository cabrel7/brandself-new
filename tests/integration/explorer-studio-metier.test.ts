import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { redis } from '../../server/utils/redis'
import { vitrines } from '../../shared/db/schema'
import type { MetierExplorerDTO, PageListeDTO, StudioExplorerDTO } from '../../shared/dto/explorer'
import { EXPLORER_COMPTEURS_CLE, EXPLORER_METIERS_FENETRE_SECONDES, EXPLORER_METIERS_LIMITE_PAR_MINUTE, EXPLORER_METIERS_MAX } from '../../shared/explorer'
import { installerIdentiteDeTest, instantane, retirerIdentiteDeTest } from './support/acces-comptes'
import { appelerExplorer, creerVitrineExplorable, desactiverCategorie, reactiverCategorie, viderCompteurs } from './explorer-api-support'
import { appelerStudio, creerCompteExplorer, ligneVitrine } from './explorer-studio-support'
import type { CompteStudio } from './explorer-studio-support'

// Explorer, studio : « Métier dans Explorer ». Le professionnel rattache sa vitrine à UN métier de niveau 3 de la taxonomie (pour les pages par
// catégorie) ; le texte libre `vitrines.metier` (affiché sur la vitrine) n'est JAMAIS modifié par ce choix. Le métier n'est pas obligatoire pour apparaître.

beforeAll(installerIdentiteDeTest)
afterAll(retirerIdentiteDeTest)
beforeEach(viderCompteurs)

async function rattacher(compte: CompteStudio, metierId: string) {
  return appelerStudio(compte, 'PUT', 'explorer/metier', { corps: { metierId } })
}

async function chercher(compte: CompteStudio | null, q: string) {
  return appelerStudio(compte, 'GET', 'explorer/metiers', { query: `?q=${encodeURIComponent(q)}` })
}

const metiersDe = (corps: unknown): MetierExplorerDTO[] => (corps as { metiers: MetierExplorerDTO[] }).metiers

async function niveauxEtEtats(ids: string[]): Promise<Array<{ id: string, niveau: number, actif: boolean }>> {
  if (ids.length === 0) return []
  const r = await db.execute<{ id: string, niveau: number, actif: boolean }>(sql`SELECT id, niveau, actif FROM explorer_categories WHERE id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`)
  return r.rows
}

describe('PUT /api/studio/explorer/metier : rattacher son métier', () => {
  it('should attach a level-3 métier, return it with its label, keep the free text métier, flush the counters cache and list the vitrine in the category page (I11)', async () => {
    const compte = await creerCompteExplorer({ metierId: null, metier: 'Diététicienne conseil', username: 'pro-dieteticienne' })
    // Une catégorie existante sans vitrine répond 200 avec une liste vide (elle n'est plus un 404 : toutes les catégories sont listées).
    const avant = await appelerExplorer('categories', { slug: 'nutritionniste' })
    expect(avant.status).toBe(200)
    expect((avant.corps as PageListeDTO).vitrines).toEqual([])
    await redis.set(EXPLORER_COMPTEURS_CLE, 'cache-perime')

    const reponse = await rattacher(compte, 'cat-nutritionniste')

    const ligne = await ligneVitrine(compte.vitrine.id)
    expect(reponse.status).toBe(200)
    expect(reponse.entetes.cacheControl).toBe('no-store')
    expect(reponse.corps).toMatchObject({ explorer: { metier: { id: 'cat-nutritionniste', libelle: 'Nutritionniste' } } })
    expect(ligne.explorerMetierId).toBe('cat-nutritionniste')
    expect(ligne.metier).toBe('Diététicienne conseil')
    expect(await redis.get(EXPLORER_COMPTEURS_CLE)).toBeNull()
    const page = await appelerExplorer('categories', { slug: 'nutritionniste' })
    expect(page.status).toBe(200)
    expect((page.corps as PageListeDTO).vitrines.map((c) => c.username)).toEqual(['pro-dieteticienne'])
  })

  it('should replace an existing attachment and read the new métier in GET /api/studio/explorer (I11)', async () => {
    const compte = await creerCompteExplorer({ metierId: 'cat-cardiologue' })

    await rattacher(compte, 'cat-nutritionniste')

    const etat = (await appelerStudio(compte, 'GET', 'explorer')).corps as { explorer: StudioExplorerDTO }
    expect(etat.explorer.metier).toMatchObject({ id: 'cat-nutritionniste', libelle: 'Nutritionniste' })
    expect(etat.explorer.metier?.chemin).toContain('Nutritionniste')
  })

  it.each([
    ['une catégorie de niveau 2', 'cat-professions-juridiques'],
    ['un domaine de niveau 1', 'cat-sante'],
    ['un identifiant inconnu', 'cat-n-existe-pas'],
  ])('should answer 422 METIER_INTROUVABLE for %s and leave the attachment unchanged (I11)', async (_nom, metierId) => {
    const compte = await creerCompteExplorer({ metierId: 'cat-cardiologue' })
    const avant = await instantane(vitrines, compte.vitrine.id)

    const reponse = await rattacher(compte, metierId)

    expect(reponse.status).toBe(422)
    expect(reponse.code).toBe('METIER_INTROUVABLE')
    expect(await instantane(vitrines, compte.vitrine.id)).toEqual(avant)
  })

  it('should answer 422 METIER_INTROUVABLE for an inactive métier, or one whose category or domain ancestor is inactive (I11)', async () => {
    const compte = await creerCompteExplorer({ metierId: 'cat-cardiologue' })

    await desactiverCategorie('cat-notaire')
    const inactif = await rattacher(compte, 'cat-notaire')
    await desactiverCategorie('cat-professions-juridiques')
    const categorieInactive = await rattacher(compte, 'cat-avocat')
    await reactiverCategorie('cat-professions-juridiques')
    await desactiverCategorie('cat-droit-justice')
    const ancetre = await rattacher(compte, 'cat-avocat')

    expect([inactif, categorieInactive, ancetre].map((r) => [r.status, r.code])).toEqual([[422, 'METIER_INTROUVABLE'], [422, 'METIER_INTROUVABLE'], [422, 'METIER_INTROUVABLE']])
    expect((await ligneVitrine(compte.vitrine.id)).explorerMetierId).toBe('cat-cardiologue')
  })

  it.each([
    ['un identifiant vide', { metierId: '' }],
    ['un champ en plus', { metierId: 'cat-avocat', vitrineId: 'autre' }],
    ['aucun identifiant', {}],
  ])('should answer 400 VALIDATION for %s (I11)', async (_nom, corps) => {
    const compte = await creerCompteExplorer({ metierId: 'cat-cardiologue' })

    const reponse = await appelerStudio(compte, 'PUT', 'explorer/metier', { corps })

    expect(reponse.status).toBe(400)
    expect(reponse.code).toBe('VALIDATION')
    expect((await ligneVitrine(compte.vitrine.id)).explorerMetierId).toBe('cat-cardiologue')
  })

  it('should only ever change the attachment of the vitrine of the session (I10)', async () => {
    const a = await creerCompteExplorer({ metierId: 'cat-cardiologue' })
    const b = await creerVitrineExplorable({ metierId: 'cat-cardiologue' })

    await rattacher(a, 'cat-nutritionniste')

    expect((await ligneVitrine(a.vitrine.id)).explorerMetierId).toBe('cat-nutritionniste')
    expect((await ligneVitrine(b.id)).explorerMetierId).toBe('cat-cardiologue')
  })
})

describe('GET /api/studio/explorer/metiers?q= : rechercher un métier', () => {
  it('should find « Kinésithérapeute » from « KINÉ » (synonym, accents and case ignored), only level-3 active métiers, never cached (I12)', async () => {
    const compte = await creerCompteExplorer()

    const reponse = await chercher(compte, 'KINÉ')

    expect(reponse.status).toBe(200)
    expect(reponse.entetes.cacheControl).toBe('no-store')
    const metiers = metiersDe(reponse.corps)
    expect(metiers).toContainEqual({ id: 'cat-kinesitherapeute', libelle: 'Kinésithérapeute', chemin: expect.stringContaining('Kinésithérapeute') })
    for (const ligne of await niveauxEtEtats(metiers.map((m) => m.id))) expect(ligne, ligne.id).toMatchObject({ niveau: 3, actif: true })
  })

  it('should answer the level-3 descendants of a category found by its synonym « juriste », and NEVER the category itself (I12)', async () => {
    const compte = await creerCompteExplorer()

    const metiers = metiersDe((await chercher(compte, 'juriste')).corps)

    const ids = metiers.map((m) => m.id)
    expect(ids).toEqual(expect.arrayContaining(['cat-avocat', 'cat-notaire']))
    expect(ids).not.toContain('cat-professions-juridiques')
    for (const ligne of await niveauxEtEtats(ids)) expect(ligne.niveau, ligne.id).toBe(3)
  })

  it('should not propose an inactive métier (I12)', async () => {
    const compte = await creerCompteExplorer()
    await desactiverCategorie('cat-notaire')

    const ids = metiersDe((await chercher(compte, 'notaire')).corps).map((m) => m.id)

    expect(ids).not.toContain('cat-notaire')
  })

  it.each([
    ['une seule lettre', 'a'],
    ['un terme vide', ''],
    ['des espaces seuls', '   '],
    ['les jokers SQL « %_ » lus littéralement', '%_'],
    ['un antislash', '\\'],
  ])('should answer { metiers: [] } for %s, without any SQL error (I12)', async (_nom, q) => {
    const compte = await creerCompteExplorer()

    const reponse = await chercher(compte, q)

    expect(reponse.status).toBe(200)
    expect(reponse.corps).toEqual({ metiers: [] })
  })

  it('should answer 400 VALIDATION above 80 characters, and accept exactly 80 (I12)', async () => {
    const compte = await creerCompteExplorer()

    const trop = await chercher(compte, 'x'.repeat(81))
    const limite = await chercher(compte, 'x'.repeat(80))

    expect(trop).toMatchObject({ status: 400, code: 'VALIDATION' })
    expect(limite.status).toBe(200)
  })

  it('should return at most EXPLORER_METIERS_MAX métiers (I12)', async () => {
    const compte = await creerCompteExplorer()
    const candidats = ['er', 'ie', 'te', 'en', 'ur', 'an']
    let terme: string | undefined
    for (const candidat of candidats) {
      const r = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM explorer_categories WHERE niveau = 3 AND actif AND lower(f_unaccent(libelle)) LIKE ${`%${candidat}%`}`)
      if ((r.rows[0]?.n ?? 0) > EXPLORER_METIERS_MAX) { terme = candidat; break }
    }
    expect(terme, 'le catalogue doit contenir plus de métiers que la limite pour un terme de deux lettres').toBeDefined()

    const metiers = metiersDe((await chercher(compte, terme!)).corps)

    expect(metiers).toHaveLength(EXPLORER_METIERS_MAX)
  })

  it('should answer 401 without a session (I12)', async () => {
    expect((await chercher(null, 'avocat')).status).toBe(401)
  })

  it('should refuse a parameter other than q (the query schema is strict)', async () => {
    const compte = await creerCompteExplorer()

    const reponse = await appelerStudio(compte, 'GET', 'explorer/metiers', { query: '?q=avocat&vitrineId=autre' })

    expect(reponse).toMatchObject({ status: 400, code: 'VALIDATION' })
  })
})

describe('limite des recherches de métiers', () => {
  it('should answer 429 with Retry-After on the search that follows the per-minute limit, without touching another user', async () => {
    const saturee = await creerCompteExplorer()
    const autre = await creerCompteExplorer()
    for (let i = 0; i < EXPLORER_METIERS_LIMITE_PAR_MINUTE; i++) {
      expect((await chercher(saturee, 'avocat')).status, `recherche n° ${i + 1}`).toBe(200)
    }

    const refusee = await chercher(saturee, 'avocat')

    expect(refusee.status).toBe(429)
    expect(refusee.code).toBe('TROP_DE_REQUETES')
    const retryAfter = Number(refusee.entetes.retryAfter)
    expect(Number.isInteger(retryAfter)).toBe(true)
    expect(retryAfter).toBeGreaterThan(0)
    expect(retryAfter).toBeLessThanOrEqual(EXPLORER_METIERS_FENETRE_SECONDES)
    expect((await chercher(autre, 'avocat')).status).toBe(200)
  })
})
