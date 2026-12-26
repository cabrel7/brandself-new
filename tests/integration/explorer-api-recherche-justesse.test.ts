// Explorer : justesse de la recherche. Le lieu écrit dans la saisie devient un filtre, le métier exact passe avant le reste, un lieu sans personne
// propose le même métier ailleurs, et chaque carte donne de quoi choisir. Base et Redis réels.
import { eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { sqlRacineTerme } from '../../server/services/explorer/pertinence'
import { services } from '../../shared/db/schema'
import type { RechercheDTO } from '../../shared/dto/explorer'
import { racineTerme } from '../../shared/explorer-termes'
import { insertMediaRow, insertRealisation, insertService } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'

beforeEach(viderCompteurs)

const ABIDJAN = { pays: 'CI', ville: 'Abidjan', villeId: 'ville-ci-abidjan' }
const FRANCEVILLE = { pays: 'GA', ville: 'Franceville', villeId: 'ville-ga-franceville' }
const POINTE_NOIRE = { pays: 'CG', ville: 'Pointe-Noire', villeId: 'ville-cg-pointe-noire' }
const DAKAR = { pays: 'SN', ville: 'Dakar', villeId: 'ville-sn-dakar' }
const PLOMBIER = { metier: 'Plombier', metierId: 'cat-plombier', accroche: 'Fuites et chauffe-eau.' }
const PHOTOGRAPHE = { metier: 'Photographe', metierId: 'cat-photographe', accroche: 'Des images qui restent.' }
const VIDEASTE = { metier: 'Vidéaste', metierId: 'cat-photographe', accroche: 'Des films qui restent.' }
const AVOCATE = { metier: 'Avocate d’affaires', metierId: 'cat-avocat', accroche: 'Vos contrats relus.' }

async function chercher(q: string, extra: Record<string, string> = {}): Promise<RechercheDTO> {
  const reponse = await appelerExplorer('recherche', {}, { q, ...extra })
  expect(reponse.status, q).toBe(200)
  return reponse.corps as RechercheDTO
}
const noms = (r: RechercheDTO): string[] => r.resultats.map((c) => c.username)
const ailleurs = (r: RechercheDTO): string[] => r.ailleurs.map((c) => c.username)

describe('Recherche : le lieu écrit dans la saisie', () => {
  it('should read a city in the query, filter on it and return it as a removable filter', async () => {
    await creerVitrineExplorable({ username: 'photo-pn', ...PHOTOGRAPHE, ...POINTE_NOIRE })
    await creerVitrineExplorable({ username: 'photo-dla', ...PHOTOGRAPHE })
    for (const q of ['photographe à Douala', 'PHOTOGRAPHE A DOUALA', 'photographe Duala', 'Douala photographe', 'photographe, Douala']) {
      const r = await chercher(q)
      expect(noms(r), q).toEqual(['photo-dla'])
      expect(r, q).toMatchObject({ filtresDetectes: { ville: { slug: 'douala', libelle: 'Douala', pays: 'CM' } }, sansResultatLocal: false, ailleurs: [] })
    }
  })

  it('should read a country, a hyphenated or apostrophed name, and a city together with its country', async () => {
    await creerVitrineExplorable({ username: 'avocate-dkr', ...AVOCATE, ...DAKAR })
    await creerVitrineExplorable({ username: 'avocate-abj', ...AVOCATE, ...ABIDJAN })
    await creerVitrineExplorable({ username: 'avocate-pn', ...AVOCATE, ...POINTE_NOIRE })
    const senegal = await chercher('avocat au senegal')
    expect(noms(senegal)).toEqual(['avocate-dkr'])
    expect(senegal.filtresDetectes).toEqual({ pays: { code: 'SN', libelle: 'Sénégal' } })
    expect(noms(await chercher("avocat en Côte d'Ivoire"))).toEqual(['avocate-abj'])
    expect(noms(await chercher('avocat pointe noire'))).toEqual(['avocate-pn'])
    const deux = await chercher('avocat Dakar Sénégal')
    expect(noms(deux)).toEqual(['avocate-dkr'])
    expect(deux.filtresDetectes).toEqual({ ville: { slug: 'dakar', libelle: 'Dakar', pays: 'SN' } })
  })

  it('should let the client lift the detected place with lieu=partout, or replace it with an explicit filter', async () => {
    await creerVitrineExplorable({ username: 'photo-pn', ...PHOTOGRAPHE, ...POINTE_NOIRE })
    await creerVitrineExplorable({ username: 'photo-dla', ...PHOTOGRAPHE })
    const partout = await chercher('photographe à Douala', { lieu: 'partout' })
    expect(noms(partout).sort()).toEqual(['photo-dla', 'photo-pn'])
    expect(partout.filtresDetectes).toEqual({})
    const explicite = await chercher('photographe à Douala', { pays: 'cg' })
    expect(noms(explicite)).toEqual(['photo-pn'])
    expect(explicite.filtresDetectes).toEqual({})
  })

  it('should only read whole words, and find a person whose name is a city when nobody is there', async () => {
    await creerVitrineExplorable({ username: 'pro-manga', prenom: 'Estelle', nom: 'Manga' })
    const manga = await chercher('manga')
    expect(noms(manga)).toEqual(['pro-manga'])
    expect(manga.filtresDetectes).toEqual({})
    await creerVitrineExplorable({ username: 'pro-victoria', prenom: 'Victoria', nom: 'Sow', ...DAKAR })
    const victoria = await chercher('Victoria')
    expect(victoria).toMatchObject({ total: 0, sansResultatLocal: true, filtresDetectes: { ville: { slug: 'limbe' } } })
    expect(ailleurs(victoria)[0]).toBe('pro-victoria')
    expect(noms(await chercher('Victoria', { lieu: 'partout' }))).toEqual(['pro-victoria'])
  })
})

describe('Recherche : personne dans le lieu demandé', () => {
  it('should say so and give the same trade elsewhere, never the wrong place as a result', async () => {
    await creerVitrineExplorable({ username: 'plombier-gabon', ...PLOMBIER, ...FRANCEVILLE })
    await creerVitrineExplorable({ username: 'photo-abj', ...PHOTOGRAPHE, ...ABIDJAN })
    for (const r of [await chercher('plombier Abidjan'), await chercher('plombier', { pays: 'ci', ville: 'abidjan' })]) {
      expect(r).toMatchObject({ resultats: [], total: 0, page: 1, pages: 1, sansResultatLocal: true })
      expect(ailleurs(r)).toEqual(['plombier-gabon'])
    }
  })

  it('should give at most 6 cards, the same country first, and never a hidden vitrine', async () => {
    for (let i = 0; i < 7; i++) await creerVitrineExplorable({ username: `plombier-ga-${i}`, ...PLOMBIER, ...FRANCEVILLE })
    await creerVitrineExplorable({ username: 'plombier-bouake', ...PLOMBIER, pays: 'CI', ville: 'Bouaké', villeId: 'ville-ci-bouake' })
    await creerVitrineExplorable({ username: 'plombier-cache', ...PLOMBIER, pays: 'CI', ville: 'Bouaké', villeId: 'ville-ci-bouake', publiee: false })
    const r = await chercher('plombier Abidjan')
    expect(r.ailleurs).toHaveLength(6)
    expect(ailleurs(r)[0]).toBe('plombier-bouake')
    expect(ailleurs(r)).not.toContain('plombier-cache')
  })

  it('should not claim a local miss without a place', async () => {
    expect(await chercher('introuvable')).toMatchObject({ total: 0, sansResultatLocal: false, ailleurs: [], filtresDetectes: {} })
  })
})

describe('Recherche : le métier exact d’abord', () => {
  it('should rank the displayed trade, then its category, then the text, whatever the daily rotation', async () => {
    // Plusieurs vitrines par rang : un ordre tiré au sort ne passerait pas.
    for (let i = 0; i < 4; i++) {
      await creerVitrineExplorable({ username: `texte-${i}`, metier: 'Wedding planner', metierId: 'cat-wedding-planner', accroche: 'Avec un photographe choisi pour vous.' })
      await creerVitrineExplorable({ username: `video-${i}`, ...VIDEASTE })
      await creerVitrineExplorable({ username: `photo-${i}`, ...PHOTOGRAPHE, metier: i % 2 === 0 ? 'Photographe' : 'Photographe de mariage' })
    }
    const rangs = noms(await chercher('photographe')).map((nom) => nom.split('-')[0])
    expect(rangs).toEqual([...Array(4).fill('photo'), ...Array(4).fill('video'), ...Array(4).fill('texte')])
    // Un mot de plus ne rend pas la main au hasard.
    expect(noms(await chercher('photographe mariage')).slice(0, 2).sort()).toEqual(['photo-1', 'photo-3'])
  })

  it.each(['coiffeuse', 'coiffeur', 'coiffeuses', 'coiffure'])('should put hairdressers, women and men, before a barber for « %s »', async (q) => {
    for (let i = 0; i < 4; i++) {
      await creerVitrineExplorable({ username: `barbier-${i}`, metier: 'Barbier', metierId: 'cat-coiffeur', accroche: 'Barbe nette.' })
      await creerVitrineExplorable({ username: `coiffe-${i}`, metier: i % 2 === 0 ? 'Coiffeuse' : 'Coiffeur', metierId: 'cat-coiffeur', accroche: 'Tresses soignées.' })
    }
    expect(noms(await chercher(q)).map((nom) => nom.split('-')[0])).toEqual([...Array(4).fill('coiffe'), ...Array(4).fill('barbier')])
  })

  it('should leave out trades that merely look alike when the trade is known, but still forgive a typo', async () => {
    await creerVitrineExplorable({ username: 'photo', ...PHOTOGRAPHE })
    await creerVitrineExplorable({ username: 'graph', metier: 'Graphiste', metierId: 'cat-graphiste', accroche: 'Logos et affiches.' })
    expect(noms(await chercher('photographe'))).toEqual(['photo'])
    expect(noms(await chercher('fotographe'))[0]).toBe('photo')
  })

  it('should find a vitrine by the title of one of its active services', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-ecg' })
    await insertService(v.id, { titre: 'Électrocardiogramme de repos' })
    const inactif = await creerVitrineExplorable({ username: 'pro-inactif' })
    await insertService(inactif.id, { titre: 'Électrocardiogramme de repos', actif: false })
    expect(noms(await chercher('electrocardiogramme repos'))).toEqual(['pro-ecg'])
  })

  it('should paginate without repeating nor losing a vitrine', async () => {
    for (let i = 0; i < 26; i++) await creerVitrineExplorable({ username: `p-${i}`, ...(i % 2 === 0 ? PHOTOGRAPHE : VIDEASTE) })
    const un = await chercher('photographe')
    const deux = await chercher('photographe', { page: '2' })
    expect(un).toMatchObject({ total: 26, pages: 2 })
    expect(new Set([...noms(un), ...noms(deux)]).size).toBe(26)
  })
})

describe('Recherche : de quoi choisir sur la carte', () => {
  it('should show the service that matches the query, else the cheapest one, and one realisation image', async () => {
    const v = await creerVitrineExplorable({ username: 'photo', ...PHOTOGRAPHE })
    await db.delete(services).where(eq(services.vitrineId, v.id))
    await insertService(v.id, { titre: 'Portrait', tarif: 'payant', prixMontant: 20_000, prixDevise: 'XAF', paiementMode: 'sur_place', dureeMin: 45 })
    await insertService(v.id, { titre: 'Reportage de mariage', tarif: 'payant', prixMontant: 250_000, prixDevise: 'XAF', paiementMode: 'sur_place', dureeMin: 480 })
    await insertService(v.id, { titre: 'Mariage civil', tarif: 'payant', prixMontant: 5_000, prixDevise: 'XAF', paiementMode: 'sur_place', actif: false })
    const image = await insertMediaRow(v.userId)
    await insertRealisation(v.id, { titre: 'Sans image' })
    await insertRealisation(v.id, { titre: 'Les noces', slug: 'les-noces', imageMediaId: image.id })
    const [mariage] = (await chercher('photographe mariage')).resultats
    expect(mariage?.serviceCorrespondant).toEqual({ titre: 'Reportage de mariage', tarif: 'payant', prix: 250_000, devise: 'XAF', duree: 480 })
    expect(mariage?.realisationVignette).toMatchObject({ slug: 'les-noces', titre: 'Les noces', image: { id: image.id } })
    const [simple] = (await chercher('photographe')).resultats
    expect(simple?.serviceCorrespondant).toMatchObject({ titre: 'Portrait', prix: 20_000 })
  })

  it('should leave the image out when there is none, give no price for a quote, and enrich the cards from elsewhere too', async () => {
    const v = await creerVitrineExplorable({ username: 'plombier-gabon', ...PLOMBIER, ...FRANCEVILLE })
    await db.delete(services).where(eq(services.vitrineId, v.id))
    await insertService(v.id, { titre: 'Chantier', type: 'devis', tarif: 'devis', dureeMin: null })
    const [carte] = (await chercher('plombier Abidjan')).ailleurs
    expect(carte?.serviceCorrespondant).toEqual({ titre: 'Chantier', tarif: 'devis', prix: null, devise: null, duree: null })
    expect(carte).not.toHaveProperty('realisationVignette')
  })
})

describe('Racine d’un terme', () => {
  it('should be the same in SQL and in TypeScript', async () => {
    const corpus = ['Coiffeuse', 'Traductrice anglais-français', 'Couturière', 'Électricienne', 'Avocate d’affaires', 'Esthéticienne et maquilleuse', 'Gros œuvre', 'Photographes', 'Bus', 'Enseignante, soutien scolaire', ' %_ ', '3D']
    for (const texte of corpus) {
      const { rows } = await db.execute<{ racine: string }>(sql`SELECT ${sqlRacineTerme(sql`${texte}::text`)} AS racine`)
      expect(rows[0]?.racine, texte).toBe(racineTerme(texte))
    }
  })
})
