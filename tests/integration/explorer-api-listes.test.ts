import { beforeEach, describe, expect, it } from 'vitest'
import { EXPLORER_PAR_PAGE, EXPLORER_SEUIL_INDEXATION } from '../../shared/explorer'
import type { AccueilExplorerDTO, PageListeDTO } from '../../shared/dto/explorer'
import type { SitemapUrlDTO } from '../../shared/dto/media'
import {
  appelerExplorer, creerVitrineExplorable, desactiverCategorie, fermerPays, reactiverCategorie, suspendreUtilisateur, viderCompteurs,
} from './explorer-api-support'
import { db } from '../../server/utils/db'
import { vitrines } from '../../shared/db/schema'
import { eq } from 'drizzle-orm'

beforeEach(viderCompteurs)

async function categorie(slug: string, query: Record<string, string> = {}) {
  return appelerExplorer('categories', { slug }, query)
}
async function usernames(slug: string): Promise<string[]> {
  return ((await categorie(slug)).corps as PageListeDTO).vitrines.map((c) => c.username)
}
async function sitemap(): Promise<string[]> {
  return ((await appelerExplorer('sitemap')).corps as { urls: SitemapUrlDTO[] }).urls.map((u) => u.loc)
}

describe('API Explorer : accueil', () => {
  it('should list only the domains and places that hold a visible vitrine, plus the latest ones', async () => {
    const vide = (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
    expect(vide).toEqual({ domaines: [], lieux: [], nouveautes: [], realisations: [], besoins: [], aLaUne: null, voisines: [], services: [], selections: [] })

    const v = await creerVitrineExplorable({ username: 'dr-un' })
    await viderCompteurs()
    const reponse = await appelerExplorer('accueil')
    expect(reponse.status).toBe(200)
    const accueil = reponse.corps as AccueilExplorerDTO
    expect(accueil.domaines).toEqual([{ slug: 'sante', libelle: 'Santé', nombre: 1 }])
    expect(accueil.lieux).toEqual(expect.arrayContaining([
      { pays: 'CM', ville: null, slug: 'cm', libelle: 'Cameroun', nombre: 1 },
      { pays: 'CM', ville: 'douala', slug: 'douala', libelle: 'Douala', nombre: 1 },
    ]))
    expect(accueil.nouveautes.map((c) => c.username)).toEqual([v.username])
    expect(accueil.nouveautes[0]).toMatchObject({ nomAffiche: expect.stringContaining('Cabrel'), metier: 'Cardiologue', ville: 'Douala', accroche: 'Votre cœur entre de bonnes mains.' })
    expect(accueil.nouveautes[0]?.photo.url).toMatch(/^\/medias\//)
  })

  it('should limit the latest to 8 and put the most recently opened first', async () => {
    for (let i = 0; i < 10; i++) await creerVitrineExplorable({ username: `pro-n${i}`, ouvertLe: new Date(Date.now() - (100 - i) * 60_000) })
    const accueil = (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
    expect(accueil.nouveautes).toHaveLength(8)
    expect(accueil.nouveautes[0]?.username).toBe('pro-n9')
  })
})

describe('API Explorer : visibilité dans les listes et le sitemap', () => {
  it('should show a complete vitrine in its category page', async () => {
    const v = await creerVitrineExplorable()
    const reponse = await categorie('cardiologue')
    expect(reponse.status).toBe(200)
    expect((reponse.corps as PageListeDTO).vitrines.map((c) => c.username)).toEqual([v.username])
  })

  it.each([
    ['sans photo', { photo: false }],
    ['sans accroche', { accroche: null }],
    ['sans service actif', { service: false }],
    ['exclue par l’administration d’Explorer', { excluLe: new Date(Date.now() - 1000) }],
    ['bloquée par l’administration', { blocageAdmin: true }],
    ['dépubliée', { publiee: false }],
    ['d’un propriétaire suspendu', { suspendu: true }],
    ['dans un pays fermé', { pays: 'FR' }],
  ])('should hide a vitrine %s everywhere (lists, places, search, sitemap) — the category then answers 404', async (_nom, options) => {
    // 3 vitrines visibles rendent la catégorie indexable : l'intruse ne doit apparaître nulle part.
    for (let i = 0; i < EXPLORER_SEUIL_INDEXATION; i++) await creerVitrineExplorable({ username: `visible-${i}` })
    const intruse = await creerVitrineExplorable({ username: 'intruse', ...options })
    await viderCompteurs()
    expect(await usernames('cardiologue')).not.toContain(intruse.username)
    const lieu = (await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'douala' })).corps as PageListeDTO
    expect(lieu.vitrines.map((c) => c.username)).not.toContain(intruse.username)
    expect(lieu.total).toBe(EXPLORER_SEUIL_INDEXATION)
    const recherche = (await appelerExplorer('recherche', {}, { q: 'cardiologue' })).corps as { resultats: Array<{ username: string }> }
    expect(recherche.resultats.map((c) => c.username)).not.toContain(intruse.username)
    const accueil = (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
    expect(accueil.nouveautes.map((c) => c.username)).not.toContain(intruse.username)
    expect(accueil.domaines[0]?.nombre).toBe(EXPLORER_SEUIL_INDEXATION)
    expect(JSON.stringify((await appelerExplorer('sitemap')).corps)).not.toContain('intruse')
  })

  it('should show a complete vitrine WITHOUT an attached métier everywhere except the category pages and their counters (rule D2: the métier is no longer required)', async () => {
    for (let i = 0; i < EXPLORER_SEUIL_INDEXATION; i++) await creerVitrineExplorable({ username: `rattachee-${i}` })
    const libre = await creerVitrineExplorable({ username: 'sans-metier', metierId: null })
    await viderCompteurs()

    const professionnels = (await appelerExplorer('professionnels')).corps as { vitrines: Array<{ username: string }>, total: number }
    expect(professionnels.vitrines.map((c) => c.username)).toContain(libre.username)
    expect(professionnels.total).toBe(EXPLORER_SEUIL_INDEXATION + 1)
    const recherche = (await appelerExplorer('recherche', {}, { q: 'cardiologue' })).corps as { resultats: Array<{ username: string }> }
    expect(recherche.resultats.map((c) => c.username)).toContain(libre.username)
    const lieu = (await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'douala' })).corps as PageListeDTO
    expect(lieu.vitrines.map((c) => c.username)).toContain(libre.username)
    expect(lieu.total).toBe(EXPLORER_SEUIL_INDEXATION + 1)
    const accueil = (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
    expect(accueil.nouveautes.map((c) => c.username)).toContain(libre.username)
    expect(accueil.lieux).toEqual(expect.arrayContaining([{ pays: 'CM', ville: null, slug: 'cm', libelle: 'Cameroun', nombre: EXPLORER_SEUIL_INDEXATION + 1 }]))
    expect(await sitemap()).toContain('/explorer/lieux/cm/douala')
    // Pages par catégorie : seules les vitrines RATTACHÉES y figurent, et elles seules sont comptées dans la catégorie.
    expect(await usernames('cardiologue')).not.toContain(libre.username)
    expect(((await categorie('cardiologue')).corps as PageListeDTO).total).toBe(EXPLORER_SEUIL_INDEXATION)
    expect(accueil.domaines[0]?.nombre).toBe(EXPLORER_SEUIL_INDEXATION)
  })

  it('should drop a vitrine from the lists once its owner is suspended, and bring it back when reinstated', async () => {
    const v = await creerVitrineExplorable()
    expect(await usernames('cardiologue')).toEqual([v.username])
    await suspendreUtilisateur(v.userId, true)
    expect((await categorie('cardiologue')).status).toBe(404)
    await suspendreUtilisateur(v.userId, false)
    expect(await usernames('cardiologue')).toEqual([v.username])
  })

  it('should make a vitrine appear only once explorer_ouvert_le is reached', async () => {
    const v = await creerVitrineExplorable({ ouvertLe: new Date(Date.now() + 3_600_000) })
    expect((await categorie('cardiologue')).status).toBe(404)
    await db.update(vitrines).set({ explorerOuvertLe: new Date(Date.now() - 1000) }).where(eq(vitrines.id, v.id))
    expect(await usernames('cardiologue')).toEqual([v.username])
  })

  it('should answer 404 for a closed country place, even when it holds vitrines, then 200 once it reopens', async () => {
    await creerVitrineExplorable()
    expect((await appelerExplorer('lieux-pays', { pays: 'cm' })).status).toBe(200)
    await fermerPays('CM')
    const ferme = await appelerExplorer('lieux-pays', { pays: 'cm' })
    expect(ferme.status).toBe(404)
    expect((await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'douala' })).status).toBe(404)
    expect((await categorie('cardiologue')).status).toBe(404)
  })
})

describe('API Explorer : catégories', () => {
  it('should answer 404 CATEGORIE_INTROUVABLE for an unknown slug, an invalid slug, an empty category and an inactive one', async () => {
    await creerVitrineExplorable()
    const inconnue = await categorie('nexiste-pas')
    expect(inconnue).toMatchObject({ status: 404, code: 'CATEGORIE_INTROUVABLE' })
    expect(await categorie('Pas Un Slug!')).toMatchObject({ status: 404, code: 'CATEGORIE_INTROUVABLE' })
    expect(await categorie('nutritionniste')).toMatchObject({ status: 404, code: 'CATEGORIE_INTROUVABLE' })
    await desactiverCategorie('cat-cardiologue')
    expect(await categorie('cardiologue')).toMatchObject({ status: 404, code: 'CATEGORIE_INTROUVABLE' })
    await reactiverCategorie('cat-cardiologue')
    expect((await categorie('cardiologue')).status).toBe(200)
  })

  it('should be non indexable with 2 vitrines, indexable with 3 and listed in the sitemap only then', async () => {
    await creerVitrineExplorable({ username: 'pro-a' })
    await creerVitrineExplorable({ username: 'pro-b' })
    await viderCompteurs()
    const deux = await categorie('cardiologue')
    expect(deux.status).toBe(200)
    expect(deux.corps).toMatchObject({ total: 2, page: 1, pages: 1, indexable: false })
    expect(await sitemap()).not.toContain('/explorer/categories/cardiologue')

    await creerVitrineExplorable({ username: 'pro-c' })
    await viderCompteurs()
    expect((await categorie('cardiologue')).corps).toMatchObject({ total: 3, indexable: true })
    const urls = await sitemap()
    expect(urls).toEqual(expect.arrayContaining(['/explorer', '/explorer/categories/cardiologue', '/explorer/lieux/cm/douala']))
    expect(urls).toContain('/explorer/categories/sante')
  })

  it('should count a domain as the sum of its sub-tree, and list its children with their counts', async () => {
    await creerVitrineExplorable({ username: 'pro-card-1', metierId: 'cat-cardiologue' })
    await creerVitrineExplorable({ username: 'pro-card-2', metierId: 'cat-cardiologue' })
    await creerVitrineExplorable({ username: 'pro-pedi-1', metierId: 'cat-pediatre', metier: 'Pédiatre' })
    await creerVitrineExplorable({ username: 'pro-dent-1', metierId: 'cat-dentiste', metier: 'Dentiste' })
    await creerVitrineExplorable({ username: 'pro-psy-1', metierId: 'cat-psychologue', metier: 'Psychologue' })
    await creerVitrineExplorable({ username: 'pro-hors', metierId: 'cat-nutritionniste', metier: 'Nutritionniste' })
    await viderCompteurs()

    const sante = (await categorie('sante')).corps as PageListeDTO
    expect(sante).toMatchObject({ titre: 'Santé', total: 5, indexable: true, fil: [] })
    expect(sante.enfants).toEqual([
      { slug: 'medecine', libelle: 'Médecine', nombre: 3 },
      { slug: 'soins-dentaires', libelle: 'Soins dentaires', nombre: 1 },
      { slug: 'sante-mentale', libelle: 'Santé mentale', nombre: 1 },
    ])
    const medecine = (await categorie('medecine')).corps as PageListeDTO
    expect(medecine).toMatchObject({ total: 3, fil: [{ slug: 'sante', libelle: 'Santé' }] })
    expect(medecine.enfants.map((e) => [e.slug, e.nombre])).toEqual([['cardiologue', 2], ['pediatre', 1]])
    const accueil = (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
    expect(accueil.domaines.find((d) => d.slug === 'sante')?.nombre).toBe(5)
    expect(accueil.domaines.find((d) => d.slug === 'bien-etre-beaute')?.nombre).toBe(1)
  })

  it('should paginate, rotate the order the same way for a given day and answer 404 beyond the last page', async () => {
    for (let i = 0; i < EXPLORER_PAR_PAGE + 1; i++) await creerVitrineExplorable({ username: `pro-p${String(i).padStart(2, '0')}` })
    const un = (await categorie('cardiologue')).corps as PageListeDTO
    const un2 = (await categorie('cardiologue')).corps as PageListeDTO
    expect(un.vitrines).toHaveLength(EXPLORER_PAR_PAGE)
    expect(un).toMatchObject({ total: EXPLORER_PAR_PAGE + 1, pages: 2, indexable: true })
    expect(un2.vitrines.map((c) => c.username)).toEqual(un.vitrines.map((c) => c.username))
    const deux = await categorie('cardiologue', { page: '2' })
    expect((deux.corps as PageListeDTO).vitrines).toHaveLength(1)
    expect((deux.corps as PageListeDTO).indexable).toBe(false)
    const noms = [...un.vitrines, ...(deux.corps as PageListeDTO).vitrines].map((c) => c.username)
    expect(new Set(noms).size).toBe(EXPLORER_PAR_PAGE + 1)
    expect((await categorie('cardiologue', { page: '3' })).status).toBe(404)
    expect((await categorie('cardiologue', { page: '21' })).status).toBe(422)
    expect((await categorie('cardiologue', { page: '0' })).status).toBe(422)
    expect((await categorie('cardiologue', { page: 'abc' })).status).toBe(422)
  })
})

describe('API Explorer : lieux', () => {
  it('should list a country with its cities, then a city, with the right breadcrumb', async () => {
    await creerVitrineExplorable({ username: 'pro-dla', ville: 'Douala', villeId: 'ville-cm-douala' })
    await creerVitrineExplorable({ username: 'pro-yde', ville: 'Yaoundé', villeId: 'ville-cm-yaounde' })
    await creerVitrineExplorable({ username: 'pro-abj', ville: 'Abidjan', villeId: 'ville-ci-abidjan', pays: 'CI' })
    await viderCompteurs()

    const pays = (await appelerExplorer('lieux-pays', { pays: 'CM' })).corps as PageListeDTO
    expect(pays).toMatchObject({ titre: 'Cameroun', total: 2, fil: [], indexable: false })
    expect(pays.enfants).toEqual(expect.arrayContaining([{ slug: 'douala', libelle: 'Douala', nombre: 1 }, { slug: 'yaounde', libelle: 'Yaoundé', nombre: 1 }]))
    expect(pays.enfants).toHaveLength(2)

    const ville = await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'douala' })
    expect(ville.status).toBe(200)
    expect(ville.corps).toMatchObject({ titre: 'Douala', total: 1, fil: [{ slug: 'cm', libelle: 'Cameroun' }], enfants: [], indexable: false })
    expect(((ville.corps as PageListeDTO).vitrines.map((c) => c.username))).toEqual(['pro-dla'])
  })

  it('should answer 404 for an unknown country, an unknown city, a city of another country, and a city without vitrine', async () => {
    await creerVitrineExplorable()
    expect((await appelerExplorer('lieux-pays', { pays: 'zz' })).status).toBe(404)
    expect((await appelerExplorer('lieux-pays', { pays: 'fr' })).status).toBe(404)
    expect((await appelerExplorer('lieux-pays', { pays: 'sn' })).status).toBe(404)
    expect((await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'nulle-part' })).status).toBe(404)
    expect((await appelerExplorer('lieux-ville', { pays: 'ci', ville: 'douala' })).status).toBe(404)
    expect((await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'bafoussam' })).status).toBe(404)
  })

  it('should be indexable and in the sitemap from 3 vitrines, with lastmod = the latest update of the counted vitrines', async () => {
    const dates = [new Date('2026-03-01T10:00:00Z'), new Date('2026-04-01T10:00:00Z'), new Date('2026-02-01T10:00:00Z')]
    for (const [i, updatedAt] of dates.entries()) await creerVitrineExplorable({ username: `pro-l${i}`, updatedAt })
    await viderCompteurs()
    const reponse = await appelerExplorer('sitemap')
    const urls = (reponse.corps as { urls: SitemapUrlDTO[] }).urls
    expect(urls.find((u) => u.loc === '/explorer/lieux/cm/douala')).toEqual({ loc: '/explorer/lieux/cm/douala', lastmod: '2026-04-01T10:00:00.000Z' })
    expect(urls.find((u) => u.loc === '/explorer/lieux/cm')?.lastmod).toBe('2026-04-01T10:00:00.000Z')
    expect((await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'douala' })).corps).toMatchObject({ indexable: true })
  })
})

describe('API Explorer : aucune fuite de coordonnées', () => {
  it('should never return an e-mail, a phone number or a WhatsApp number from any route', async () => {
    for (let i = 0; i < 3; i++) await creerVitrineExplorable({ username: `pro-f${i}` })
    await viderCompteurs()
    const reponses = [
      await appelerExplorer('accueil'),
      await categorie('cardiologue'),
      await categorie('sante'),
      await appelerExplorer('lieux-pays', { pays: 'cm' }),
      await appelerExplorer('lieux-ville', { pays: 'cm', ville: 'douala' }),
      await appelerExplorer('recherche', {}, { q: 'cardiologue' }),
      await appelerExplorer('sitemap'),
    ]
    for (const r of reponses) {
      expect(r.status).toBe(200)
      const texte = JSON.stringify(r.corps)
      expect(texte).not.toContain('secret-contact')
      expect(texte).not.toContain('+237600000000')
      expect(texte).not.toContain('+237611111111')
      expect(texte).not.toMatch(/email|telephone|whatsapp|explorerExclu|blocage|userId/i)
    }
  })
})
