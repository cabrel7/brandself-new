// Explorer : pages de ville, de pays et de catégorie. Réalisations et métiers présents viennent de TOUTE la liste, pas de la page affichée ; la
// première place d'une page de métier revient à quelqu'un de ce métier.
import { beforeEach, describe, expect, it } from 'vitest'
import type { PageListeDTO } from '../../shared/dto/explorer'
import { EXPLORER_PAR_PAGE } from '../../shared/explorer'
import { insertMediaRow, insertRealisation } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'
import type { VitrineCreee } from './explorer-api-support'

beforeEach(viderCompteurs)

const AVOCAT = { metier: 'Avocat', metierId: 'cat-avocat' }

async function illustrer(vitrine: VitrineCreee, nombre: number): Promise<void> {
  for (let i = 0; i < nombre; i++) await insertRealisation(vitrine.id, { titre: `R${i}`, imageMediaId: (await insertMediaRow(vitrine.userId)).id })
}
async function page(route: 'lieux-ville' | 'lieux-pays' | 'categories', params: Record<string, string>, query: Record<string, string> = {}): Promise<PageListeDTO> {
  return (await appelerExplorer(route, params, query)).corps as PageListeDTO
}

describe('Pages de liste : réalisations et métiers de toute la liste', () => {
  it('should aggregate the trades over the whole list, beyond the displayed page', async () => {
    for (let i = 0; i < EXPLORER_PAR_PAGE; i++) await creerVitrineExplorable({ username: `cardio-${i}` })
    for (let i = 0; i < 3; i++) await creerVitrineExplorable({ username: `avocat-${i}`, ...AVOCAT })
    await creerVitrineExplorable({ username: 'libre', metierId: null })
    await creerVitrineExplorable({ username: 'cache', ...AVOCAT, publiee: false })
    await creerVitrineExplorable({ username: 'yaounde', ...AVOCAT, ville: 'Yaoundé', villeId: 'ville-cm-yaounde' })
    const attendu = [{ slug: 'cardiologue', libelle: 'Cardiologue', nombre: EXPLORER_PAR_PAGE }, { slug: 'avocat', libelle: 'Avocat', nombre: 3 }]
    expect((await page('lieux-ville', { pays: 'cm', ville: 'douala' })).metiersPresents).toEqual(attendu)
    expect((await page('lieux-ville', { pays: 'cm', ville: 'douala' }, { page: '2' })).metiersPresents).toEqual(attendu)
    expect((await page('lieux-pays', { pays: 'cm' })).metiersPresents?.map((m) => m.nombre)).toEqual([EXPLORER_PAR_PAGE, 4])
    expect(await page('categories', { slug: 'sante' })).not.toHaveProperty('metiersPresents')
  })

  it('should give at most 8 realisations, at most 2 per vitrine, interleaved, taken from the whole list', async () => {
    for (let i = 0; i < EXPLORER_PAR_PAGE; i++) await creerVitrineExplorable({ username: `sans-${i}` })
    for (let i = 0; i < 2; i++) await illustrer(await creerVitrineExplorable({ username: `avec-${i}` }), 4)
    const ailleurs = await creerVitrineExplorable({ username: 'ailleurs', ...AVOCAT, pays: 'SN', ville: 'Dakar', villeId: 'ville-sn-dakar' })
    await illustrer(ailleurs, 1)
    for (const liste of [
      await page('lieux-ville', { pays: 'cm', ville: 'douala' }), await page('lieux-pays', { pays: 'cm' }), await page('categories', { slug: 'cardiologue' }),
      await page('categories', { slug: 'cardiologue' }, { page: '2' }),
    ]) {
      const auteurs = liste.realisations.map((r) => r.vitrine.username)
      expect([...auteurs].sort()).toEqual(['avec-0', 'avec-0', 'avec-1', 'avec-1'])
      expect(auteurs[0]).not.toBe(auteurs[1])
      expect(auteurs[1]).not.toBe(auteurs[2])
    }
    for (let i = 2; i < 10; i++) await illustrer(await creerVitrineExplorable({ username: `avec-${i}` }), 2)
    const huit = (await page('categories', { slug: 'sante' })).realisations
    expect(new Set(huit.map((r) => r.vitrine.username)).size).toBe(8)
    expect(huit).toHaveLength(8)
  })

  it('should answer empty lists for a place without vitrine', async () => {
    expect(await page('lieux-ville', { pays: 'cm', ville: 'bafoussam' })).toMatchObject({ realisations: [], metiersPresents: [] })
  })
})

describe('Page d’un métier : la première place', () => {
  it('should put those who show this trade first, over every page, then the others', async () => {
    const PHOTO = { metierId: 'cat-photographe' }
    for (let i = 0; i < 6; i++) await creerVitrineExplorable({ username: `video-${i}`, metier: 'Vidéaste', ...PHOTO })
    for (let i = 0; i < 3; i++) await creerVitrineExplorable({ username: `photo-${i}`, metier: i === 0 ? 'Photographe de mariage' : 'photographe', ...PHOTO })
    const ordre = (await page('categories', { slug: 'photographe' })).vitrines.map((v) => v.username.split('-')[0])
    expect(ordre).toEqual([...Array(3).fill('photo'), ...Array(6).fill('video')])
  })
})
