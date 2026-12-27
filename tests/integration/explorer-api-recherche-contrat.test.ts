// Explorer : contrat de `GET /api/explorer/recherche` lu par l'interface. `terme` = ce qui est réellement cherché ; un champ sans objet est absent.
// Base et Redis réels.
import { beforeEach, describe, expect, it } from 'vitest'
import type { RechercheDTO } from '../../shared/dto/explorer'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'

beforeEach(viderCompteurs)

async function chercher(q: string, extra: Record<string, string> = {}): Promise<RechercheDTO> {
  const reponse = await appelerExplorer('recherche', {}, { q, ...extra })
  expect(reponse.status, q).toBe(200)
  return reponse.corps as RechercheDTO
}

describe('Recherche : `terme`, le texte réellement cherché', () => {
  it.each([
    ['photographe', 'photographe'],
    ['Photographe à Douala', 'Photographe'],
    ['photographe Duala', 'photographe'],
    ['Médecin du cœur, Yaoundé', 'Médecin du cœur'],
    ['Pointe-Noire photographe', 'photographe'],
    ['avocat Dakar Sénégal', 'avocat'],
    ['Médecin Douala'.normalize('NFD'), 'Médecin'.normalize('NFD')],
    ['Douala', ''],
    ['x Douala', ''],
  ])('Given « %s » Then `terme` vaut « %s » : l’écriture de la personne, sans le lieu, même écrit dans une variante', async (q, terme) => {
    expect((await chercher(q)).terme).toBe(terme)
  })

  it('should give the query as sent with lieu=partout or an explicit place', async () => {
    expect((await chercher('Photographe à Duala', { lieu: 'partout' })).terme).toBe('Photographe à Duala')
    expect((await chercher('Photographe à Duala', { pays: 'cg' })).terme).toBe('Photographe à Duala')
  })

  it('should leave the optional fields out, never null, when there is nothing to say', async () => {
    await creerVitrineExplorable({ username: 'cardio' })
    const r = await chercher('cardiologue')
    expect(r.total).toBe(1)
    expect(r).not.toHaveProperty('suggestion')
    expect(r).not.toHaveProperty('resultatsProches')
  })
})

describe('Octet nul dans la saisie', () => {
  it.each(['recherche', 'professionnels'] as const)('should answer 422 RECHERCHE_INVALIDE on %s, never a database error', async (route) => {
    expect(await appelerExplorer(route, {}, { q: 'ab\u0000cd' })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
  })
})
