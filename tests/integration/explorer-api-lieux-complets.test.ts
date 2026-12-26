// Explorer : les listes de pays, de villes et de domaines sont COMPLÈTES (tout ce qui est ouvert ou actif, même à 0 vitrine), et la page d'un
// lieu ou d'un domaine existant sans vitrine répond 200 avec une liste vide. Les règles SEO ne bougent pas : sous 3 vitrines, ni index ni sitemap.
import { and, eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { explorerCategories, explorerVilles, pays } from '../../shared/db/schema'
import type { AccueilExplorerDTO, PageListeDTO } from '../../shared/dto/explorer'
import type { SitemapUrlDTO } from '../../shared/dto/media'
import { appelerExplorer, creerVitrineExplorable, desactiverCategorie, fermerPays, rouvrirPays, viderCompteurs } from './explorer-api-support'

const PAGE_VIDE = { vitrines: [], total: 0, page: 1, pages: 1, indexable: false }

beforeEach(viderCompteurs)

async function accueil(): Promise<AccueilExplorerDTO> {
  return (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
}
async function sitemap(): Promise<string[]> {
  return ((await appelerExplorer('sitemap')).corps as { urls: SitemapUrlDTO[] }).urls.map((u) => u.loc)
}
async function basculerVille(id: string, actif: boolean): Promise<void> {
  await db.update(explorerVilles).set({ actif }).where(eq(explorerVilles.id, id))
}

describe('Explorer accueil : listes complètes', () => {
  it('should list every open country, even with 0 vitrine, and no closed one', async () => {
    const ouverts = await db.select({ code: pays.code }).from(pays).where(eq(pays.explorerOuvert, true))
    const lieux = (await accueil()).lieux.filter((l) => l.ville === null)
    expect(lieux.map((l) => l.pays).sort()).toEqual(ouverts.map((p) => p.code).sort())
    expect(lieux).toContainEqual({ pays: 'SN', ville: null, slug: 'sn', libelle: 'Sénégal', nombre: 0 })
    expect(lieux.map((l) => l.pays)).not.toContain('BF')
  })

  it('should list a country as soon as it opens, and drop it with its cities when it closes', async () => {
    await rouvrirPays('BF')
    expect((await accueil()).lieux).toContainEqual({ pays: 'BF', ville: null, slug: 'bf', libelle: 'Burkina Faso', nombre: 0 })
    await fermerPays('SN')
    expect((await accueil()).lieux.filter((l) => l.pays === 'SN')).toEqual([])
  })

  it('should list every active city of the open countries, even with 0 vitrine, and no inactive one', async () => {
    const attendues = await db.select({ slug: explorerVilles.slug }).from(explorerVilles).innerJoin(pays, eq(pays.code, explorerVilles.paysCode))
      .where(and(eq(explorerVilles.actif, true), eq(pays.explorerOuvert, true)))
    const villes = (await accueil()).lieux.filter((l) => l.ville !== null)
    expect(villes.map((l) => l.slug).sort()).toEqual(attendues.map((v) => v.slug).sort())
    expect(villes).toContainEqual({ pays: 'BJ', ville: 'parakou', slug: 'parakou', libelle: 'Parakou', nombre: 0 })
    await basculerVille('ville-bj-parakou', false)
    try {
      expect((await accueil()).lieux.map((l) => l.slug)).not.toContain('parakou')
    } finally {
      await basculerVille('ville-bj-parakou', true)
    }
  })

  it('should list every active domain in the taxonomy order, even with 0 vitrine, and no inactive one', async () => {
    const attendus = await db.select({ slug: explorerCategories.slug }).from(explorerCategories)
      .where(and(eq(explorerCategories.niveau, 1), eq(explorerCategories.actif, true))).orderBy(explorerCategories.ordre)
    const domaines = (await accueil()).domaines
    expect(domaines).toHaveLength(13)
    expect(domaines.map((d) => d.slug)).toEqual(attendus.map((d) => d.slug))
    expect(domaines).toContainEqual({ slug: 'mode-couture', libelle: 'Mode et couture', nombre: 0 })
    await desactiverCategorie('cat-mode-couture')
    expect((await accueil()).domaines.map((d) => d.slug)).not.toContain('mode-couture')
  })

  it('should keep real counts, and put the places that hold vitrines first', async () => {
    await creerVitrineExplorable({ username: 'pro-dla' })
    await creerVitrineExplorable({ username: 'pro-dkr', pays: 'SN', ville: 'Dakar', villeId: 'ville-sn-dakar' })
    await creerVitrineExplorable({ username: 'pro-dkr-2', pays: 'SN', ville: 'Dakar', villeId: 'ville-sn-dakar' })
    await viderCompteurs()
    const { lieux, domaines } = await accueil()
    expect(lieux.filter((l) => l.ville === null).slice(0, 3).map((l) => [l.pays, l.nombre])).toEqual([['SN', 2], ['CM', 1], ['BJ', 0]])
    expect(lieux.filter((l) => l.ville !== null).slice(0, 3).map((l) => [l.slug, l.nombre])).toEqual([['dakar', 2], ['douala', 1], ['abidjan', 0]])
    expect(domaines[0]).toEqual({ slug: 'sante', libelle: 'Santé', nombre: 3 })
    expect(domaines.slice(1).every((d) => d.nombre === 0)).toBe(true)
  })
})

describe('Explorer : page existante sans vitrine', () => {
  it('should answer 200 with an empty list and all the cities for an open country without vitrine', async () => {
    const reponse = await appelerExplorer('lieux-pays', { pays: 'ga' })
    expect(reponse.status).toBe(200)
    expect(reponse.corps).toMatchObject({ titre: 'Gabon', fil: [], ...PAGE_VIDE })
    expect((reponse.corps as PageListeDTO).enfants).toEqual([
      { slug: 'franceville', libelle: 'Franceville', nombre: 0 },
      { slug: 'libreville', libelle: 'Libreville', nombre: 0 },
      { slug: 'oyem', libelle: 'Oyem', nombre: 0 },
      { slug: 'port-gentil', libelle: 'Port-Gentil', nombre: 0 },
    ])
  })

  it('should answer 200 with an empty list for an active city without vitrine', async () => {
    const reponse = await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'bafoussam' })
    expect(reponse.status).toBe(200)
    expect(reponse.corps).toMatchObject({ titre: 'Bafoussam', fil: [{ slug: 'cm', libelle: 'Cameroun' }], enfants: [], ...PAGE_VIDE })
  })

  it.each([
    ['domaine', 'droit-justice', [['professions-juridiques', 0]]],
    ['catégorie', 'professions-juridiques', [['avocat', 0], ['notaire', 0], ['huissier-de-justice', 0]]],
    ['métier', 'avocat', []],
  ])('should answer 200 with an empty list and all the children for a %s without vitrine', async (_niveau, slug, enfants) => {
    const reponse = await appelerExplorer('categories', { slug })
    expect(reponse.status).toBe(200)
    expect(reponse.corps).toMatchObject(PAGE_VIDE)
    expect((reponse.corps as PageListeDTO).enfants.map((e) => [e.slug, e.nombre])).toEqual(enfants)
  })

  it('should still answer 404 for an unknown slug, a closed country, an inactive city and a page beyond the last one', async () => {
    expect(await appelerExplorer('categories', { slug: 'nexiste-pas' })).toMatchObject({ status: 404, code: 'CATEGORIE_INTROUVABLE' })
    expect(await appelerExplorer('categories', { slug: 'droit-justice' }, { page: '2' })).toMatchObject({ status: 404, code: 'CATEGORIE_INTROUVABLE' })
    expect(await appelerExplorer('lieux-pays', { pays: 'zz' })).toMatchObject({ status: 404, code: 'LIEU_INTROUVABLE' })
    expect(await appelerExplorer('lieux-pays', { pays: 'bf' })).toMatchObject({ status: 404, code: 'LIEU_INTROUVABLE' })
    expect(await appelerExplorer('lieux-pays', { pays: 'ga' }, { page: '2' })).toMatchObject({ status: 404, code: 'LIEU_INTROUVABLE' })
    expect(await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'nulle-part' })).toMatchObject({ status: 404, code: 'LIEU_INTROUVABLE' })
    expect(await appelerExplorer('lieux-ville', { pays: 'ga', ville: 'douala' })).toMatchObject({ status: 404, code: 'LIEU_INTROUVABLE' })
    await basculerVille('ville-cm-bafoussam', false)
    try {
      expect(await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'bafoussam' })).toMatchObject({ status: 404, code: 'LIEU_INTROUVABLE' })
    } finally {
      await basculerVille('ville-cm-bafoussam', true)
    }
  })
})

// Migration 0041. La France fait partie des pays ouverts rétablis par explorer-api-support autour de chaque test (son ouverture par la migration est
// prouvée par migration-0041-explorer-france.test.ts) ; les villes, elles, viennent de la migration.
describe('Explorer : la France et ses villes', () => {
  const VILLES_FR = [
    'bordeaux', 'fresnes', 'grenoble', 'lille', 'livry-gargan', 'lyon', 'marseille', 'montpellier', 'nantes', 'nice', 'paris', 'rennes', 'strasbourg', 'toulouse',
  ]
  beforeEach(() => rouvrirPays('FR'))

  it('should answer 200 with every French city, even without vitrine, on the country page and on the home page', async () => {
    const reponse = await appelerExplorer('lieux-pays', { pays: 'fr' })
    expect(reponse.status).toBe(200)
    expect(reponse.corps).toMatchObject({ titre: 'France', ...PAGE_VIDE })
    expect((reponse.corps as PageListeDTO).enfants.map((e) => e.slug)).toEqual(VILLES_FR)
    expect((await accueil()).lieux.filter((l) => l.pays === 'FR' && l.ville !== null).map((l) => l.slug)).toEqual(VILLES_FR)
  })

  it('should answer 200 for each French city, and list the vitrine attached to it', async () => {
    for (const ville of VILLES_FR) expect((await appelerExplorer('lieux-ville', { pays: 'fr', ville })).status, ville).toBe(200)
    await creerVitrineExplorable({ username: 'pro-livry', pays: 'FR', ville: 'Livry-Gargan', villeId: 'ville-fr-livry-gargan' })
    await viderCompteurs()
    const page = (await appelerExplorer('lieux-ville', { pays: 'fr', ville: 'livry-gargan' })).corps as PageListeDTO
    expect(page).toMatchObject({ titre: 'Livry-Gargan', fil: [{ slug: 'fr', libelle: 'France' }], total: 1 })
    expect(page.vitrines.map((v) => v.username)).toEqual(['pro-livry'])
    expect(((await appelerExplorer('lieux-pays', { pays: 'fr' })).corps as PageListeDTO).enfants[0]).toEqual({ slug: 'livry-gargan', libelle: 'Livry-Gargan', nombre: 1 })
  })
})

describe('Explorer : référencement inchangé', () => {
  it('should keep every empty or thin page out of the index and of the sitemap', async () => {
    expect(await sitemap()).toEqual([])
    await creerVitrineExplorable({ username: 'pro-a' })
    await creerVitrineExplorable({ username: 'pro-b' })
    await viderCompteurs()
    expect(await sitemap()).toEqual(['/explorer'])
    expect((await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'douala' })).corps).toMatchObject({ total: 2, indexable: false })
    expect((await appelerExplorer('lieux-pays', { pays: 'sn' })).corps).toMatchObject({ total: 0, indexable: false })
    await creerVitrineExplorable({ username: 'pro-c' })
    await viderCompteurs()
    const urls = await sitemap()
    expect(urls).toEqual(expect.arrayContaining(['/explorer/lieux/cm', '/explorer/lieux/cm/douala', '/explorer/categories/sante']))
    expect(urls.filter((u) => u.startsWith('/explorer/lieux/'))).toHaveLength(2)
    expect(urls.filter((u) => u.startsWith('/explorer/categories/'))).toHaveLength(3)
  })
})
