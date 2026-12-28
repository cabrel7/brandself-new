// Explorer : une personne déjà montrée plus haut sur l'accueil ne revient dans une rangée que faute d'alternative. Ordre de la page : visages (les
// ACCUEIL_VISAGES_MAX premières nouveautés), « À la une », ses voisines, réalisations, services. Base et Redis réels.
import { beforeEach, describe, expect, it } from 'vitest'
import { ACCUEIL_PAR_VITRINE_MAX, ACCUEIL_RANGEE_MIN, ACCUEIL_VISAGES_MAX } from '../../shared/dto/explorer'
import type { AccueilExplorerDTO, PageServicesExplorerDTO } from '../../shared/dto/explorer'
import { EXPLORER_REALISATIONS_ACCUEIL } from '../../shared/explorer'
import { EXPLORER_SERVICES_ACCUEIL, EXPLORER_VOISINES } from '../../shared/explorer-besoins'
import { insertMediaRow, insertRealisation, insertService } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'
import type { VitrineExplorableOptions } from './explorer-api-support'

beforeEach(viderCompteurs)

const MINUTE_MS = 60_000
async function accueil(): Promise<AccueilExplorerDTO> {
  return (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
}
/** Vitrine numéro `i` (0 = la plus récente) : trois réalisations et trois services, tous plus récents que ceux de la suivante. */
async function creer(i: number, options: VitrineExplorableOptions = {}): Promise<void> {
  const v = await creerVitrineExplorable({ username: `v-${String(i).padStart(2, '0')}`, ouvertLe: new Date(Date.now() - (i + 1) * MINUTE_MS), ...options })
  for (let n = 0; n < 3; n++) {
    const createdAt = new Date(Date.now() - (i * 10 + n) * MINUTE_MS)
    await insertRealisation(v.id, { slug: `r-${n}`, titre: `R${n}`, imageMediaId: (await insertMediaRow(v.userId)).id, createdAt })
    await insertService(v.id, { slug: `s-${n}`, titre: `S${n}`, createdAt })
  }
}
const usernames = (cartes: Array<{ vitrine: { username: string } }>): string[] => cartes.map((c) => c.vitrine.username)
function sansVoisinIdentique(liste: string[]): void {
  for (let i = 1; i < liste.length; i++) expect(liste[i]).not.toBe(liste[i - 1])
}
const auPlusDeux = (liste: string[]): boolean => [...new Set(liste)].every((u) => liste.filter((x) => x === u).length <= ACCUEIL_PAR_VITRINE_MAX)

describe('Accueil : personne n’est montré deux fois tant qu’il y a quelqu’un d’autre', () => {
  it('should give every row its own people when there are enough vitrines', async () => {
    const assez = ACCUEIL_VISAGES_MAX + 1 + EXPLORER_VOISINES + EXPLORER_REALISATIONS_ACCUEIL + EXPLORER_SERVICES_ACCUEIL
    for (let i = 0; i < assez; i++) await creer(i)
    const a = await accueil()
    const visages = a.nouveautes.slice(0, ACCUEIL_VISAGES_MAX).map((v) => v.username)
    expect(visages).toEqual(['v-00', 'v-01', 'v-02', 'v-03', 'v-04'])
    const rangees = [visages, [a.aLaUne?.username ?? ''], a.voisines.map((v) => v.username), [...new Set(usernames(a.realisations))], [...new Set(usernames(a.services))]]
    expect(a.realisations).toHaveLength(EXPLORER_REALISATIONS_ACCUEIL)
    expect(a.services).toHaveLength(EXPLORER_SERVICES_ACCUEIL)
    expect(a.voisines).toHaveLength(EXPLORER_VOISINES)
    const tous = rangees.flat()
    expect(new Set(tous).size, tous.join(' ')).toBe(tous.length)
    for (const rangee of [usernames(a.realisations), usernames(a.services)]) sansVoisinIdentique(rangee)
  })

  it('should keep full rows with few vitrines: newcomers first, then people already shown, still 2 each and interleaved', async () => {
    for (let i = 0; i < 10; i++) await creer(i)
    const a = await accueil()
    const deja = new Set([...a.nouveautes.slice(0, ACCUEIL_VISAGES_MAX).map((v) => v.username), a.aLaUne?.username ?? '', ...a.voisines.map((v) => v.username)])
    expect(deja.size).toBe(ACCUEIL_VISAGES_MAX + 1 + EXPLORER_VOISINES)
    const realisations = usernames(a.realisations)
    const inedites = Array.from({ length: 10 }, (_, i) => `v-0${i}`).filter((u) => !deja.has(u))
    expect(realisations.slice(0, inedites.length)).toEqual(inedites)
    for (const [rangee, taille] of [[realisations, EXPLORER_REALISATIONS_ACCUEIL], [usernames(a.services), EXPLORER_SERVICES_ACCUEIL]] as const) {
      expect(rangee).toHaveLength(taille)
      expect(auPlusDeux(rangee)).toBe(true)
      sansVoisinIdentique(rangee)
    }
  })

  it('should not empty a row for want of anyone else', async () => {
    await creer(0)
    await creer(1)
    const a = await accueil()
    expect(a.aLaUne).not.toBeNull()
    expect(usernames(a.realisations).sort()).toEqual(['v-00', 'v-00', 'v-01', 'v-01'])
    expect(a.realisations.length).toBeGreaterThanOrEqual(ACCUEIL_RANGEE_MIN)
    expect(a.services).toHaveLength(4)
  })
})

describe('Page Domaines : une photo du domaine', () => {
  async function rayons(): Promise<NonNullable<PageServicesExplorerDTO['rayons']>> {
    return ((await appelerExplorer('services')).corps as PageServicesExplorerDTO).rayons ?? []
  }

  it('should give each domain the realisation of someone whose displayed trade is one of the domain, not a service picture', async () => {
    const DEV = { metierId: 'cat-developpeur-web', accroche: 'Des sites.' }
    const voisin = await creerVitrineExplorable({ username: 'voisin', metier: 'Créateur de jeux', ...DEV, ouvertLe: new Date(Date.now() - 900 * MINUTE_MS) })
    await insertRealisation(voisin.id, { titre: 'Jeu', imageMediaId: (await insertMediaRow(voisin.userId)).id, enVedette: true })
    const dev = await creerVitrineExplorable({ username: 'dev', metier: 'Développeuse web', ...DEV })
    await insertService(dev.id, { titre: 'Prototype', imageMediaId: (await insertMediaRow(dev.userId)).id })
    await insertRealisation(dev.id, { titre: 'Seconde', imageMediaId: (await insertMediaRow(dev.userId)).id, ordre: 2 })
    const premiere = await insertMediaRow(dev.userId)
    await insertRealisation(dev.id, { titre: 'Première', imageMediaId: premiere.id, ordre: 1 })
    await insertRealisation(dev.id, { titre: 'Masquée', imageMediaId: (await insertMediaRow(dev.userId)).id, ordre: 0, actif: false })
    const [tech] = await rayons()
    expect(tech?.slug).toBe('technologie-numerique')
    expect(tech?.photo?.id).toBe(premiere.id)
    expect((await rayons())[0]?.photo).toEqual(tech?.photo)
  })

  it('should leave `photo` out when the domain has no visible realisation', async () => {
    const v = await creerVitrineExplorable({ username: 'sans' })
    await insertRealisation(v.id, { titre: 'Sans image' })
    const cachee = await creerVitrineExplorable({ username: 'cachee', publiee: false })
    await insertRealisation(cachee.id, { imageMediaId: (await insertMediaRow(cachee.userId)).id })
    const [sante] = await rayons()
    expect(sante?.slug).toBe('sante')
    expect(sante).not.toHaveProperty('photo')
  })
})
