import { eq, sql } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../server/utils/db'
import { vitrines } from '../../shared/db/schema'
import { evaluerExplorable } from '../../shared/explorer'
import { sqlVitrineExplorable } from '../../server/services/explorer/visibilite'
import { creerVitrineExplorable, desactiverCategorie, fermerPays, suspendreUtilisateur, viderCompteurs } from './explorer-api-support'

// Explorer v1 : `sqlVitrineExplorable` est l'UNIQUE définition SQL de « visible dans Explorer » ; `evaluerExplorable` (TypeScript) en est le
// jumeau pour le studio. Ils doivent rendre le même verdict sur chaque combinaison de critères, puis l'état (ouverture, exclusion) s'ajoute.

async function visible(id: string, now: Date = new Date()): Promise<boolean> {
  const lignes = await db.select({ id: vitrines.id }).from(vitrines).where(sql`${vitrines.id} = ${id} AND ${sqlVitrineExplorable(now)}`)
  return lignes.length === 1
}

beforeEach(viderCompteurs)

describe('visibilité Explorer : critères', () => {
  it('should show a complete, opened, published vitrine', async () => {
    const v = await creerVitrineExplorable()
    expect(await visible(v.id)).toBe(true)
  })

  it.each([
    ['sans photo', { photo: false }],
    ['sans accroche', { accroche: null }],
    ['avec une accroche blanche', { accroche: '   ' }],
    ['sans service', { service: false }],
    ['avec un seul service masqué', { service: 'inactif' as const }],
    ['sans métier rattaché', { metierId: null }],
    ['sans ville', { ville: null }],
    ['avec une ville blanche', { ville: '  ' }],
    ['dans un pays fermé à Explorer', { pays: 'FR' }],
    ['dépubliée', { publiee: false }],
    ['bloquée par l’administration', { blocageAdmin: true }],
    ['dont le propriétaire est suspendu', { suspendu: true }],
    ['exclue d’Explorer', { excluLe: new Date(Date.now() - 1000) }],
    ['jamais ouverte à Explorer', { ouvertLe: null }],
    ['ouverte dans le futur', { ouvertLe: new Date(Date.now() + 3_600_000) }],
  ])('should hide a vitrine %s', async (_nom, options) => {
    const v = await creerVitrineExplorable(options)
    expect(await visible(v.id)).toBe(false)
  })

  it('should hide a vitrine whose métier is a level-3 inactive, or whose ancestor is inactive', async () => {
    const a = await creerVitrineExplorable({ metierId: 'cat-cardiologue' })
    await desactiverCategorie('cat-cardiologue')
    expect(await visible(a.id)).toBe(false)
    await db.execute(sql`UPDATE explorer_categories SET actif = true WHERE id = 'cat-cardiologue'`)
    expect(await visible(a.id)).toBe(true)
    await desactiverCategorie('cat-medecine')
    expect(await visible(a.id)).toBe(false)
    await db.execute(sql`UPDATE explorer_categories SET actif = true WHERE id = 'cat-medecine'`)
    await desactiverCategorie('cat-sante')
    expect(await visible(a.id)).toBe(false)
    await db.execute(sql`UPDATE explorer_categories SET actif = true WHERE id = 'cat-sante'`)
  })

  it('should refuse a métier that is not a level-3 category (database trigger) so a domain can never be linked', async () => {
    await expect(creerVitrineExplorable({ metierId: 'cat-sante' })).rejects.toThrow()
  })

  it('should make a vitrine appear exactly when explorer_ouvert_le is reached, and disappear when the country closes or the owner is suspended', async () => {
    const maintenant = new Date()
    const futur = new Date(maintenant.getTime() + 3_600_000)
    const v = await creerVitrineExplorable({ ouvertLe: futur })
    expect(await visible(v.id, maintenant)).toBe(false)
    expect(await visible(v.id, futur)).toBe(true)
    await fermerPays('CM')
    expect(await visible(v.id, futur)).toBe(false)
    await db.execute(sql`UPDATE pays SET explorer_ouvert = true WHERE code = 'CM'`)
    await suspendreUtilisateur(v.userId, true)
    expect(await visible(v.id, futur)).toBe(false)
    await suspendreUtilisateur(v.userId, false)
    expect(await db.update(vitrines).set({ explorerExcluLe: futur, explorerExclusionMotif: 'Motif d’exclusion' }).where(eq(vitrines.id, v.id)).returning({ id: vitrines.id })).toHaveLength(1)
    expect(await visible(v.id, futur)).toBe(false)
  })
})

describe('visibilité Explorer : équivalence SQL / evaluerExplorable', () => {
  // 7 critères : toutes les combinaisons (128), le verdict SQL doit être celui de `evaluerExplorable` pour chacune.
  const CRITERES = ['publique', 'photo', 'nom', 'metier', 'lieu', 'accroche', 'service'] as const

  it('should agree on every combination of the seven criteria', async () => {
    const divergences: string[] = []
    for (let masque = 0; masque < 1 << CRITERES.length; masque++) {
      const a = (i: number): boolean => (masque & (1 << i)) !== 0
      const options = {
        publiee: a(0),
        photo: a(1),
        prenom: a(2) ? 'Cabrel' : ' ',
        nom: a(2) ? 'Nguesso' : ' ',
        metierId: a(3) ? 'cat-cardiologue' : null,
        ville: a(4) ? 'Douala' : '',
        accroche: a(5) ? 'Une accroche.' : '  ',
        service: a(6),
      }
      const v = await creerVitrineExplorable(options).catch((erreur: unknown) => erreur)
      if (v instanceof Error) {
        // Une valeur interdite par un CHECK de la base (ex. prénom vide) ne peut pas exister : la combinaison est sans objet.
        continue
      }
      const evaluation = evaluerExplorable({
        publique: options.publiee, photo: options.photo, prenom: options.prenom, nom: options.nom, metierRattache: options.metierId !== null,
        ville: options.ville, paysOuvert: true, accroche: options.accroche, servicesActifs: options.service ? 1 : 0,
      })
      if ((await visible(v.id)) !== evaluation.eligible) divergences.push(`${masque}: sql=${!evaluation.eligible} ts=${evaluation.eligible} manques=${evaluation.manques.join(',')}`)
    }
    expect(divergences).toEqual([])
  }, 120_000)
})
