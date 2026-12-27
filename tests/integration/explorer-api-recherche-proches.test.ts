// Explorer : une ressemblance n'est pas un résultat (elle devient une suggestion), une demande naturelle ne finit pas à zéro, et le service montré répond à la
// recherche. Base et Redis réels.
import { eq } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import type { RechercheDTO } from '../../shared/dto/explorer'
import { services } from '../../shared/db/schema'
import { db } from '../../server/utils/db'
import { insertService } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'
import type { VitrineCreee } from './explorer-api-support'

beforeEach(viderCompteurs)

const DAKAR = { pays: 'SN', ville: 'Dakar', villeId: 'ville-sn-dakar' }
const NOCES = { username: 'noces', metier: 'Wedding planner', metierId: 'cat-wedding-planner', accroche: 'Une seule personne coordonne tout.' }
const COIFFURE = { metier: 'Coiffeuse', metierId: 'cat-coiffeur', accroche: 'Tresses et nattes.' }
const TRAITEUR = { username: 'traiteur', metier: 'Cuisinier traiteur', metierId: null, accroche: 'Buffets de mariage et repas d’entreprise.' }

async function chercher(q: string, extra: Record<string, string> = {}): Promise<RechercheDTO> {
  await viderCompteurs()
  const reponse = await appelerExplorer('recherche', {}, { q, ...extra })
  expect(reponse.status, q).toBe(200)
  return reponse.corps as RechercheDTO
}
const noms = (r: RechercheDTO): string[] => r.resultats.map((c) => c.username)

/** Vitrine dont les seuls services sont ceux donnés (titre, prix en francs ; null = sur devis). */
async function avecServices(options: Parameters<typeof creerVitrineExplorable>[0], liste: Array<[titre: string, prix: number | null]>): Promise<VitrineCreee> {
  const vitrine = await creerVitrineExplorable(options)
  await db.delete(services).where(eq(services.vitrineId, vitrine.id))
  for (const [titre, prix] of liste) {
    await insertService(vitrine.id, prix === null
      ? { titre, type: 'devis', tarif: 'devis', dureeMin: null }
      : { titre, tarif: 'payant', prixMontant: prix, prixDevise: 'XAF', paiementMode: 'sur_place' })
  }
  return vitrine
}

describe('Recherche : une ressemblance est une suggestion, pas un résultat', () => {
  it('should answer nobody to « massage » and suggest « mariage »', async () => {
    await creerVitrineExplorable(NOCES)
    const r = await chercher('massage')
    expect(r).toMatchObject({ resultats: [], total: 0, categories: [], suggestion: 'mariage' })
    expect(r).not.toHaveProperty('resultatsProches')
  })

  it('should answer nobody to « chauffeur », neither a hairdresser nor a barber', async () => {
    await creerVitrineExplorable({ username: 'coiffeuse', ...COIFFURE })
    await creerVitrineExplorable({ username: 'barbier', ...COIFFURE, metier: 'Barbier' })
    expect(await chercher('chauffeur')).toMatchObject({ resultats: [], total: 0, suggestion: 'coiffeur' })
  })

  it('should only suggest a term that leads to someone, in the words of Explorer', async () => {
    const vide = await chercher('massage')
    expect(vide.total).toBe(0)
    expect(vide).not.toHaveProperty('suggestion')
    await creerVitrineExplorable({ username: 'avocate', metier: 'Avocate', metierId: 'cat-avocat' })
    const { suggestion } = await chercher('avocta')
    expect(suggestion).toBe('avocat')
    expect(noms(await chercher(suggestion ?? ''))).toEqual(['avocate'])
  })

  it('should not correct a trade that is well written but that nobody has', async () => {
    await creerVitrineExplorable({ username: 'nutri', metier: 'Nutritionniste', metierId: 'cat-nutritionniste', accroche: 'Mangez mieux.' })
    expect(await chercher('gynécologue')).not.toHaveProperty('suggestion')
  })

  it('should still take a typo for the trade itself', async () => {
    await creerVitrineExplorable({ username: 'photo', metier: 'Photographe', metierId: 'cat-photographe', accroche: 'Des images.' })
    const r = await chercher('fotographe')
    expect(noms(r)).toEqual(['photo'])
    expect(r).not.toHaveProperty('suggestion')
  })
})

describe('Recherche : une partie des mots quand personne ne les a tous', () => {
  beforeEach(async () => {
    await avecServices({ username: 'robes', metier: 'Couturière', metierId: 'cat-couturier', accroche: 'Travail soigné.' }, [['Uniformes', 5_000], ['Robe en pagne', 20_000]])
    await avecServices({ username: 'coiffe', ...COIFFURE }, [['Tresses', 5_000], ['Coiffure de mariée', 30_000]])
    await creerVitrineExplorable({ username: 'autre' })
  })

  it('should answer « robe de mariée » with who makes dresses first, and say these are close results', async () => {
    const r = await chercher('robe de mariée')
    expect(noms(r)).toEqual(['robes', 'coiffe'])
    expect(r).toMatchObject({ total: 2, resultatsProches: true, sansResultatLocal: false, terme: 'robe de mariée' })
    expect(r.resultats.map((c) => c.serviceCorrespondant?.titre)).toEqual(['Robe en pagne', 'Coiffure de mariée'])
    expect(r).not.toHaveProperty('suggestion')
  })

  it('should not announce close results when someone answers every word', async () => {
    await avecServices({ username: 'complet' }, [['Robe de mariée', 90_000]])
    const r = await chercher('robe de mariée')
    expect(noms(r)).toEqual(['complet'])
    expect(r).not.toHaveProperty('resultatsProches')
  })

  it('should keep only the most telling words: a common one brings nobody by itself', async () => {
    for (let i = 0; i < 4; i++) await creerVitrineExplorable({ username: `entreprise-${i}`, accroche: 'Conseil pour votre entreprise.' })
    expect(noms(await chercher('robe entreprise'))).toEqual(['robes'])
  })

  it('should look elsewhere, and say so, when nobody is close in the place', async () => {
    const r = await chercher('robe de mariée Dakar')
    expect(r).toMatchObject({ total: 0, sansResultatLocal: true, resultatsProches: true })
    expect(r.ailleurs.map((c) => c.username)).toEqual(['robes', 'coiffe'])
    await avecServices({ username: 'robes-dkr', ...DAKAR }, [['Robe du soir', 40_000]])
    const ici = await chercher('robe de mariée Dakar')
    expect(noms(ici)).toEqual(['robes-dkr'])
    expect(ici).toMatchObject({ sansResultatLocal: false, resultatsProches: true, ailleurs: [] })
  })

  it('should never take a namesake, nor the beginning of another word, for a close result', async () => {
    await creerVitrineExplorable({ username: 'amadou', prenom: 'Amadou', nom: 'Sow', accroche: 'Soins du visage.' })
    for (const q of ['amadou introuvable', 'visa introuvable']) expect(await chercher(q), q).toMatchObject({ total: 0 })
  })
})

describe('Recherche : abréviations et variantes', () => {
  it.each([
    ['cours de maths', 'Mathématiques et français, cours du soir.'],
    ['mathématiques', 'Prof de maths depuis dix ans.'],
    ['resto', 'Photos pour les restaurants.'],
    ['déco', 'Décoration de salons.'],
    ['ordi', 'Réparation d’ordinateurs.'],
  ])('should find with « %s » who writes « %s »', async (q, accroche) => {
    await creerVitrineExplorable({ username: 'trouve', accroche })
    await creerVitrineExplorable({ username: 'autre' })
    const r = await chercher(q)
    expect(noms(r)).toEqual(['trouve'])
    expect(r).not.toHaveProperty('resultatsProches')
  })

  it('should recognise a trade behind its abbreviation, and not read « prof » in « professionnel »', async () => {
    await creerVitrineExplorable({ username: 'comptable', metier: 'Expert-comptable', metierId: 'cat-expert-comptable', accroche: 'Vos comptes à jour.' })
    await creerVitrineExplorable({ username: 'dev', metier: 'Développeur web', metierId: 'cat-developpeur-web', accroche: 'Des sites légers.' })
    await creerVitrineExplorable({ username: 'coach', metier: 'Coach professionnel', metierId: 'cat-coach-professionnel', accroche: 'Avancer.' })
    await creerVitrineExplorable({ username: 'prof', metier: 'Professeur de piano', metierId: null, accroche: 'Du piano.' })
    expect(noms(await chercher('compta'))).toEqual(['comptable'])
    expect(noms(await chercher('info'))).toEqual(['dev'])
    expect(noms(await chercher('prof'))).toEqual(['prof'])
  })
})

describe('Recherche : le service montré répond à la recherche', () => {
  it('should show no service at all rather than an unrelated one', async () => {
    await avecServices(TRAITEUR, [['Plateaux-repas pour bureaux', 3_000], ['Chef à domicile', 50_000]])
    const [carte] = (await chercher('mariage')).resultats
    expect(carte?.username).toBe('traiteur')
    expect(carte).not.toHaveProperty('serviceCorrespondant')
  })

  it('should show the matching title of a vitrine found by its text, and any service of who has the trade', async () => {
    await avecServices(TRAITEUR, [['Plateaux-repas pour bureaux', 3_000], ['Buffet de mariage', 200_000]])
    await avecServices(NOCES, [['Coordination du jour J', 100_000]])
    const parNom = new Map((await chercher('mariage')).resultats.map((c) => [c.username, c.serviceCorrespondant?.titre]))
    expect(parNom).toEqual(new Map([['noces', 'Coordination du jour J'], ['traiteur', 'Buffet de mariage']]))
  })

  it('should prefer the title that opens with the searched word: « site web » is a site to create, not one to speed up', async () => {
    await avecServices({ username: 'dev', metier: 'Développeuse web', metierId: 'cat-developpeur-web', accroche: 'Des sites légers.' }, [
      ['Accélération d’un site existant', 30_000], ['Visite conseil', 1_000], ['Site d’une page', 90_000],
    ])
    expect((await chercher('site web')).resultats[0]?.serviceCorrespondant?.titre).toBe('Site d’une page')
  })

  it('should show no service when only a place or a name is searched', async () => {
    await creerVitrineExplorable({ username: 'awa', prenom: 'Awa', nom: 'Fall' })
    for (const q of ['Douala', 'Awa Fall']) {
      const [carte] = (await chercher(q)).resultats
      expect(carte?.username, q).toBe('awa')
      expect(carte, q).not.toHaveProperty('serviceCorrespondant')
    }
  })
})

describe('Recherche : « Domaines proches »', () => {
  it.each(['photographe', 'Photographes', 'photographe Douala'])('should not send back for « %s » the category that is exactly the query', async (q) => {
    await creerVitrineExplorable({ username: 'photo', metier: 'Photographe', metierId: 'cat-photographe' })
    const r = await chercher(q)
    expect(r.total).toBe(1)
    expect(r.categories.map((c) => c.slug)).not.toContain('photographe')
  })

  it('should keep the category reached by a synonym or a part of its name', async () => {
    await creerVitrineExplorable(NOCES)
    expect((await chercher('mariage')).categories).toEqual([{ slug: 'wedding-planner', libelle: 'Wedding planner' }])
  })
})
