// Explorer : filtres et facettes calculés par l'API (services, professionnels, réalisations), et la liste publique des réalisations.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { services } from '../../shared/db/schema'
import type { EnfantExplorerDTO, LieuExplorerDTO, PageProfessionnelsExplorerDTO, PageRealisationsExplorerDTO, PageServicesExplorerDTO } from '../../shared/dto/explorer'
import { EXPLORER_LIMITE_PAR_MINUTE, EXPLORER_PAR_PAGE } from '../../shared/explorer'
import { insertMediaRow, insertRealisation, insertService } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'
import type { Route, VitrineCreee } from './explorer-api-support'

beforeEach(viderCompteurs)

const PARIS = { pays: 'FR', ville: 'Paris', villeId: 'ville-fr-paris' }
const YAOUNDE = { ville: 'Yaoundé', villeId: 'ville-cm-yaounde' }
const DOMAINES = 13

async function lire<T>(route: Route, query: Record<string, string> = {}): Promise<T> {
  const reponse = await appelerExplorer(route, {}, query)
  expect(reponse.status, JSON.stringify(query)).toBe(200)
  return reponse.corps as T
}
const listeServices = (query?: Record<string, string>) => lire<PageServicesExplorerDTO>('services', query)
const professionnels = (query?: Record<string, string>) => lire<PageProfessionnelsExplorerDTO>('professionnels', query)
const realisations = (query?: Record<string, string>) => lire<PageRealisationsExplorerDTO>('realisations', query)

async function payant(vitrineId: string, titre: string, prix: number, devise = 'XAF') {
  await insertService(vitrineId, { titre, tarif: 'payant', prixMontant: prix, prixDevise: devise, paiementMode: 'sur_place' })
}
async function sansService(vitrine: VitrineCreee): Promise<VitrineCreee> {
  await db.delete(services).where(eq(services.vitrineId, vitrine.id))
  return vitrine
}
async function illustrer(vitrine: VitrineCreee, titres: string[]): Promise<void> {
  for (const titre of titres) await insertRealisation(vitrine.id, { titre, imageMediaId: (await insertMediaRow(vitrine.userId)).id })
}
const nonNuls = (liste: Array<EnfantExplorerDTO | LieuExplorerDTO>): Record<string, number> => Object.fromEntries(liste.filter((e) => e.nombre > 0).map((e) => [e.slug, e.nombre]))
const nombres = (tranches: Array<{ cle: string, nombre: number }>): number[] => tranches.map((t) => t.nombre)

describe('Services : filtres et facettes', () => {
  beforeEach(async () => {
    const dla = await sansService(await creerVitrineExplorable({ username: 'sante-dla' }))
    await payant(dla.id, 'Bilan', 10_000)
    await payant(dla.id, 'Suivi', 50_000)
    const yde = await sansService(await creerVitrineExplorable({ username: 'droit-yde', metier: 'Avocat', metierId: 'cat-avocat', ...YAOUNDE }))
    await payant(yde.id, 'Contrat', 150_000)
    const paris = await sansService(await creerVitrineExplorable({ username: 'sante-paris', ...PARIS }))
    await payant(paris.id, 'Visite', 6_000, 'EUR')
    const libre = await sansService(await creerVitrineExplorable({ username: 'libre', metierId: null, villeId: null, ville: 'Loum' }))
    await payant(libre.id, 'Divers', 1_000)
  })
  const titres = (p: PageServicesExplorerDTO): string[] => p.services.map((s) => s.titre).sort()

  it('should filter by domain, country, city and budget, alone or together', async () => {
    expect(titres(await listeServices({ domaine: 'sante' }))).toEqual(['Bilan', 'Suivi', 'Visite'])
    expect(titres(await listeServices({ pays: 'cm' }))).toEqual(['Bilan', 'Contrat', 'Divers', 'Suivi'])
    expect(titres(await listeServices({ pays: 'cm', ville: 'yaounde' }))).toEqual(['Contrat'])
    expect(titres(await listeServices({ ville: 'paris' }))).toEqual(['Visite'])
    const croise = await listeServices({ domaine: 'sante', pays: 'cm', tranche: '25000-100000' })
    expect(titres(croise)).toEqual(['Suivi'])
    expect(croise).toMatchObject({ total: 1, pages: 1 })
    expect(titres(await listeServices({ domaine: 'inconnu' }))).toEqual([])
    // Un slug de métier n'est pas un domaine.
    expect(titres(await listeServices({ domaine: 'avocat' }))).toEqual([])
  })

  it('should count each facet under the OTHER filters, zero included, and never a price in cents in a franc tranche', async () => {
    const { facettes, tranches } = await listeServices()
    expect(facettes.domaines).toHaveLength(DOMAINES)
    expect(nonNuls(facettes.domaines)).toEqual({ 'sante': 3, 'droit-justice': 1 })
    expect(nonNuls(facettes.lieux)).toEqual({ cm: 4, fr: 1, douala: 2, yaounde: 1, paris: 1 })
    expect(facettes.lieux).toContainEqual({ pays: 'SN', ville: 'dakar', slug: 'dakar', libelle: 'Dakar', nombre: 0 })
    expect(nombres(facettes.tranches)).toEqual([2, 1, 1])
    expect(tranches).toEqual(facettes.tranches)

    const sante = (await listeServices({ domaine: 'sante' })).facettes
    expect(nonNuls(sante.domaines)).toEqual({ 'sante': 3, 'droit-justice': 1 })
    expect(nonNuls(sante.lieux)).toEqual({ cm: 2, fr: 1, douala: 2, paris: 1 })
    expect(nombres(sante.tranches)).toEqual([1, 1, 0])

    const paris = (await listeServices({ pays: 'fr', ville: 'paris' })).facettes
    expect(nonNuls(paris.domaines)).toEqual({ sante: 1 })
    expect(nonNuls(paris.lieux)).toEqual({ cm: 4, fr: 1, douala: 2, yaounde: 1, paris: 1 })
    expect(nombres(paris.tranches)).toEqual([0, 0, 0])

    const cher = (await listeServices({ tranche: 'plus-100000' })).facettes
    expect(nonNuls(cher.domaines)).toEqual({ 'droit-justice': 1 })
    expect(nonNuls(cher.lieux)).toEqual({ cm: 1, yaounde: 1 })
    expect(nombres(cher.tranches)).toEqual([2, 1, 1])
  })

  it('should announce exactly what each choice returns', async () => {
    const { facettes } = await listeServices()
    for (const d of facettes.domaines) expect((await listeServices({ domaine: d.slug })).total, d.slug).toBe(d.nombre)
    for (const l of facettes.lieux.filter((x) => x.nombre > 0)) {
      expect((await listeServices({ pays: l.pays, ...(l.ville === null ? {} : { ville: l.ville }) })).total, l.slug).toBe(l.nombre)
    }
  })

  it('should give the shelves only without any filter, and answer 404 beyond the last page', async () => {
    expect((await listeServices()).rayons?.length).toBe(2)
    const filtres: Array<Record<string, string>> = [{ domaine: 'sante' }, { pays: 'cm' }, { ville: 'douala' }]
    for (const filtre of filtres) expect(await listeServices(filtre)).not.toHaveProperty('rayons')
    expect(await appelerExplorer('services', {}, { page: '2' })).toMatchObject({ status: 404, code: 'SERVICE_INTROUVABLE' })
    expect(await appelerExplorer('services', {}, { domaine: 'mode-couture', page: '2' })).toMatchObject({ status: 404 })
    expect(await appelerExplorer('services', {}, { pays: 'cmr' })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
  })

  it('should sort each currency on its own: francs, then euros, then dollars', async () => {
    const v = await creerVitrineExplorable({ username: 'devises', metier: 'Styliste', metierId: 'cat-styliste' })
    await sansService(v)
    await payant(v.id, 'USD 10', 1_000, 'USD')
    await payant(v.id, 'EUR 90', 9_000, 'EUR')
    await payant(v.id, 'EUR 5', 500, 'EUR')
    await payant(v.id, 'USD 80', 8_000, 'USD')
    await payant(v.id, 'XAF 20000', 20_000)
    const ordre = async (tri: string) => (await listeServices({ domaine: 'mode-couture', tri })).services.map((s) => s.titre)
    expect(await ordre('prix-asc')).toEqual(['XAF 20000', 'EUR 5', 'EUR 90', 'USD 10', 'USD 80'])
    expect(await ordre('prix-desc')).toEqual(['XAF 20000', 'EUR 90', 'EUR 5', 'USD 80', 'USD 10'])
  })
})

describe('Professionnels : filtres, domaine et facettes', () => {
  beforeEach(async () => {
    await creerVitrineExplorable({ username: 'cardio-dla', prenom: 'Awa', nom: 'Fall' })
    await creerVitrineExplorable({ username: 'coiffe-yde', prenom: 'Nadège', nom: 'Ondo', metier: 'Coiffeuse', metierId: 'cat-coiffeur', ...YAOUNDE })
    await creerVitrineExplorable({ username: 'cardio-paris', prenom: 'Thomas', nom: 'Lenoir', ...PARIS })
    await creerVitrineExplorable({ username: 'libre', prenom: 'Kwame', nom: 'Asante', metier: 'Traiteur', metierId: null })
  })
  const usernames = (p: PageProfessionnelsExplorerDTO): string[] => p.vitrines.map((v) => v.username).sort()

  it('should filter by domain, country, city, and by name or trade', async () => {
    expect(usernames(await professionnels({ domaine: 'sante' }))).toEqual(['cardio-dla', 'cardio-paris'])
    expect(usernames(await professionnels({ pays: 'cm', domaine: 'sante' }))).toEqual(['cardio-dla'])
    expect(usernames(await professionnels({ ville: 'yaounde' }))).toEqual(['coiffe-yde'])
    expect(usernames(await professionnels({ q: 'NADEGE' }))).toEqual(['coiffe-yde'])
    expect(usernames(await professionnels({ q: 'coiffeur' }))).toEqual(['coiffe-yde'])
    expect(usernames(await professionnels({ q: 'cardio thomas' }))).toEqual(['cardio-paris'])
    // L'accroche et la ville ne comptent pas : c'est un filtre de nom ou de métier, pas la recherche.
    expect(usernames(await professionnels({ q: 'bonnes mains' }))).toEqual([])
    expect(usernames(await professionnels({ q: '%%' }))).toEqual([])
    expect((await professionnels({ q: 'cardio' })).total).toBe(2)
  })

  it('should tell the domain of each professional and count the domains and places under the other filters', async () => {
    const page = await professionnels()
    const domaines = Object.fromEntries(page.vitrines.map((v) => [v.username, v.domaine]))
    expect(domaines['cardio-dla']).toEqual({ slug: 'sante', libelle: 'Santé' })
    expect(domaines['libre']).toBeNull()
    expect(page.facettes.domaines).toHaveLength(DOMAINES)
    expect(nonNuls(page.facettes.domaines)).toEqual({ 'sante': 2, 'bien-etre-beaute': 1 })
    expect(nonNuls((await professionnels({ domaine: 'sante', pays: 'fr' })).facettes.domaines)).toEqual({ sante: 1 })
    expect(nonNuls((await professionnels({ q: 'coiffeuse' })).facettes.domaines)).toEqual({ 'bien-etre-beaute': 1 })
    expect(nonNuls((await professionnels({ domaine: 'sante' })).facettes.lieux)).toEqual({ cm: 1, fr: 1, douala: 1, paris: 1 })
  })

  it('should sort by domain in the taxonomy order, contiguous groups, unattached last', async () => {
    const page = await professionnels({ tri: 'domaine' })
    expect(page.groupes).toEqual(['sante', 'sante', 'bien-etre-beaute', null])
    expect(page.vitrines.map((v) => v.username)).toEqual(['cardio-dla', 'cardio-paris', 'coiffe-yde', 'libre'])
  })
})

describe('Réalisations : liste publique', () => {
  it('should list active, illustrated realisations of visible vitrines, with their author and no contact', async () => {
    const v = await creerVitrineExplorable({ username: 'dr-r' })
    await illustrer(v, ['Pont du Wouri'])
    await insertRealisation(v.id, { titre: 'Sans image' })
    await insertRealisation(v.id, { titre: 'Inactive', actif: false, imageMediaId: (await insertMediaRow(v.userId)).id })
    await illustrer(await creerVitrineExplorable({ username: 'cachee', publiee: false }), ['Cachée'])
    await illustrer(await creerVitrineExplorable({ username: 'exclue', excluLe: new Date(Date.now() - 1000) }), ['Exclue'])
    const reponse = await appelerExplorer('realisations')
    expect(reponse.status).toBe(200)
    expect(reponse.entetes['cache-control']).toBe('public, max-age=10')
    const page = reponse.corps as PageRealisationsExplorerDTO
    expect(page).toMatchObject({ total: 1, page: 1, pages: 1 })
    expect(page.realisations).toHaveLength(1)
    expect(page.realisations[0]).toMatchObject({
      titre: 'Pont du Wouri', image: { url: expect.stringMatching(/^\/medias\//) }, domaine: { slug: 'sante', libelle: 'Santé' },
      vitrine: { username: 'dr-r', nomAffiche: expect.stringContaining('Cabrel'), metier: 'Cardiologue', ville: 'Douala', photo: { url: expect.stringMatching(/^\/medias\//) } },
    })
    expect(JSON.stringify(page)).not.toMatch(/secret-contact|\+237|email|telephone|whatsapp|userId/i)
  })

  it('should filter by domain and place, with facets under the other filters', async () => {
    await illustrer(await creerVitrineExplorable({ username: 'sante-dla' }), ['A', 'B'])
    await illustrer(await creerVitrineExplorable({ username: 'photo-paris', metier: 'Photographe', metierId: 'cat-photographe', ...PARIS }), ['C'])
    const titres = async (query: Record<string, string>) => (await realisations(query)).realisations.map((r) => r.titre).sort()
    expect(await titres({ domaine: 'sante' })).toEqual(['A', 'B'])
    expect(await titres({ pays: 'fr' })).toEqual(['C'])
    expect(await titres({ pays: 'cm', ville: 'douala' })).toEqual(['A', 'B'])
    expect(await titres({ domaine: 'sante', pays: 'fr' })).toEqual([])
    const { facettes } = await realisations({ domaine: 'sante' })
    expect(nonNuls(facettes.domaines)).toEqual({ 'sante': 2, 'photo-video-evenementiel': 1 })
    expect(nonNuls(facettes.lieux)).toEqual({ cm: 2, douala: 2 })
  })

  it('should interleave the vitrines, keep the same order the same day, paginate without repeating, then answer 404', async () => {
    for (let n = 0; n < 5; n++) await illustrer(await creerVitrineExplorable({ username: `r-${n}` }), Array.from({ length: 5 }, (_, i) => `V${n}R${i}`))
    const un = await realisations()
    expect(un).toMatchObject({ total: EXPLORER_PAR_PAGE + 1, pages: 2 })
    expect(un.realisations).toHaveLength(EXPLORER_PAR_PAGE)
    for (let i = 1; i < un.realisations.length; i++) expect(un.realisations[i]?.vitrine.username).not.toBe(un.realisations[i - 1]?.vitrine.username)
    expect((await realisations()).realisations).toEqual(un.realisations)
    const titres = [...un.realisations, ...(await realisations({ page: '2' })).realisations].map((r) => r.titre)
    expect(new Set(titres).size).toBe(EXPLORER_PAR_PAGE + 1)
    expect(titres).not.toEqual([...titres].sort())
    expect(await appelerExplorer('realisations', {}, { page: '3' })).toMatchObject({ status: 404, code: 'REALISATION_INTROUVABLE' })
    expect(await appelerExplorer('realisations', {}, { page: '21' })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
  })

  it('should answer an empty page 1 without any realisation, and share the per-address limit', async () => {
    expect(await realisations()).toMatchObject({ realisations: [], total: 0, page: 1, pages: 1 })
    const ip = { ip: '203.0.113.88' }
    for (let i = 0; i < EXPLORER_LIMITE_PAR_MINUTE; i++) expect((await appelerExplorer('realisations', {}, {}, ip)).status).toBe(200)
    expect((await appelerExplorer('realisations', {}, {}, ip)).status).toBe(429)
    expect((await appelerExplorer('accueil', {}, {}, ip)).status).toBe(429)
  })
})
