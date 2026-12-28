// Explorer : une personne cherchée par son nom passe avant tout, même si ce nom contient une ville (« Victoria Ngo ») ou un métier (« Marie Couturier »), et un pays
// fermé à Explorer reste un mot cherché. Base et Redis réels.
import { beforeEach, describe, expect, it } from 'vitest'
import type { RechercheDTO } from '../../shared/dto/explorer'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'

beforeEach(viderCompteurs)

const LIMBE = { ville: 'Limbé', villeId: 'ville-cm-limbe' }
const NICE = { pays: 'FR', ville: 'Nice', villeId: 'ville-fr-nice' }
const DAKAR = { pays: 'SN', ville: 'Dakar', villeId: 'ville-sn-dakar' }
const COUTURE = { metier: 'Couturier', metierId: 'cat-couturier', accroche: 'Tenues sur mesure.' }
const BOUCHERIE = { metier: 'Boucher', metierId: null, accroche: 'Viandes fraîches.' }

async function chercher(q: string, extra: Record<string, string> = {}): Promise<RechercheDTO> {
  const reponse = await appelerExplorer('recherche', {}, { q, ...extra })
  expect(reponse.status, q).toBe(200)
  return reponse.corps as RechercheDTO
}
const noms = (r: RechercheDTO): string[] => r.resultats.map((c) => c.username)
const ailleurs = (r: RechercheDTO): string[] => r.ailleurs.map((c) => c.username)

describe('Recherche : un nom qui contient un lieu', () => {
  beforeEach(async () => {
    // Plusieurs homonymes : un ordre tiré au sort ne passerait pas.
    for (let i = 0; i < 5; i++) await creerVitrineExplorable({ username: `ngo-${i}`, prenom: 'Paul', nom: 'Ngo' })
    await creerVitrineExplorable({ username: 'victoria-ngo', prenom: 'Victoria', nom: 'Ngo', ...DAKAR })
  })

  it('should put « Victoria Ngo » first among every Ngo with lieu=partout', async () => {
    const r = await chercher('Victoria Ngo', { lieu: 'partout' })
    expect(noms(r)[0]).toBe('victoria-ngo')
    expect(noms(r)).toHaveLength(6)
  })

  it('should find her outside the city read in her name, before the Ngo of that city', async () => {
    const seule = await chercher('Victoria Ngo')
    expect(noms(seule)).toEqual(['victoria-ngo'])
    expect(seule.sansResultatLocal).toBe(false)
    for (let i = 0; i < 4; i++) await creerVitrineExplorable({ username: `limbe-${i}`, prenom: 'Paul', nom: 'Ngo', ...LIMBE })
    const deux = await chercher('ngo victoria')
    expect(noms(deux)[0]).toBe('victoria-ngo')
    expect(noms(deux).slice(1).sort()).toEqual(['limbe-0', 'limbe-1', 'limbe-2', 'limbe-3'])
    expect(deux.filtresDetectes).toMatchObject({ ville: { slug: 'limbe' } })
  })

  it('should keep a place SENT by the client strict, and open `ailleurs` with her', async () => {
    const r = await chercher('Victoria Ngo', { pays: 'fr' })
    expect(r).toMatchObject({ total: 0, sansResultatLocal: true })
    expect(ailleurs(r)[0]).toBe('victoria-ngo')
  })

  it('should answer « Nice » with the people of Nice and the person called Nice, first', async () => {
    for (let i = 0; i < 4; i++) await creerVitrineExplorable({ username: `nicois-${i}`, ...NICE })
    await creerVitrineExplorable({ username: 'nice-uwase', prenom: 'Nice', nom: 'Uwase' })
    const r = await chercher('Nice')
    expect(noms(r)[0]).toBe('nice-uwase')
    expect(noms(r).slice(1).sort()).toEqual(['nicois-0', 'nicois-1', 'nicois-2', 'nicois-3'])
    expect(noms(await chercher('Nice', { lieu: 'partout' }))[0]).toBe('nice-uwase')
  })

  it('should read whole words only: « Man » is not « Manga »', async () => {
    await creerVitrineExplorable({ username: 'manga', prenom: 'Estelle', nom: 'Manga' })
    await creerVitrineExplorable({ username: 'man', prenom: 'Joseph', nom: 'Man' })
    expect(noms(await chercher('Man', { lieu: 'partout' }))[0]).toBe('man')
    expect(ailleurs(await chercher('Man'))[0]).toBe('man')
  })
})

describe('Recherche : un nom qui est un métier', () => {
  it.each([['Marie Couturier', COUTURE], ['Marie Boucher', BOUCHERIE]])('should put « %s » before everyone of that trade', async (q, metier) => {
    const nom = q.split(' ')[1]!
    for (let i = 0; i < 5; i++) await creerVitrineExplorable({ username: `metier-${i}`, prenom: 'Marie', nom: `Sow${i}`, ...metier })
    await creerVitrineExplorable({ username: 'marie', prenom: 'Marie', nom })
    expect(noms(await chercher(q))[0]).toBe('marie')
    // Avec sa ville, elle reste devant.
    expect(noms(await chercher(`${q} Douala`))[0]).toBe('marie')
  })
})

describe('Recherche : un pays fermé à Explorer', () => {
  it('should stay in the searched text: it cannot be a filter', async () => {
    await creerVitrineExplorable({ username: 'visa-canada', accroche: 'Vos dossiers de visa pour le Canada.' })
    await creerVitrineExplorable({ username: 'visa-autre', accroche: 'Vos dossiers de visa pour la Chine.' })
    const r = await chercher('visa Canada')
    expect(noms(r)).toEqual(['visa-canada'])
    expect(r).toMatchObject({ terme: 'visa Canada', filtresDetectes: {}, sansResultatLocal: false })
    expect(r).not.toHaveProperty('resultatsProches')
  })
})
