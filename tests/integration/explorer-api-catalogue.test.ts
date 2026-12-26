import { beforeEach, describe, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { EXPLORER_CHEMIN_PROFESSIONNELS, EXPLORER_CHEMIN_SERVICES, EXPLORER_SEUIL_INDEXATION, EXPLORER_LIMITE_PAR_MINUTE, EXPLORER_PAR_PAGE, EXPLORER_REALISATIONS_ACCUEIL } from '../../shared/explorer'
import { ACCUEIL_PAR_VITRINE_MAX, RAYON_PAR_VITRINE_MAX, RAYON_SERVICES_MAX, SERVICES_GRATUITS_MAX } from '../../shared/dto/explorer'
import type { AccueilExplorerDTO, PageProfessionnelsExplorerDTO, PageServicesExplorerDTO } from '../../shared/dto/explorer'
import { db } from '../../server/utils/db'
import { services, vitrines } from '../../shared/db/schema'
import { fakeEvent } from '../support/h3'
import { appeler } from './support/notifications'
import { insertMediaRow, insertRealisation, insertService } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'

// Drapeau EXPLORER_PUBLIC piloté comme dans explorer-api-ferme.test.ts (sa lecture de l'environnement est prouvée ailleurs).
const etat = vi.hoisted(() => ({ ouvert: true }))
vi.mock('../../server/services/explorer/ferme', async (original) => ({
  ...(await original<typeof import('../../server/services/explorer/ferme')>()),
  explorerPublic: () => etat.ouvert,
}))

beforeEach(async () => {
  etat.ouvert = true
  await viderCompteurs()
})

async function accueil(): Promise<AccueilExplorerDTO> {
  return (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
}
async function professionnels(query: Record<string, string> = {}): Promise<PageProfessionnelsExplorerDTO> {
  return (await appelerExplorer('professionnels', {}, query)).corps as PageProfessionnelsExplorerDTO
}
async function listeServices(query: Record<string, string> = {}): Promise<PageServicesExplorerDTO> {
  return (await appelerExplorer('services', {}, query)).corps as PageServicesExplorerDTO
}
async function realisationAvecImage(vitrineId: string, userId: string, surcharges: Parameters<typeof insertRealisation>[1] = {}) {
  const image = await insertMediaRow(userId)
  return insertRealisation(vitrineId, { imageMediaId: image.id, ...surcharges })
}
/** Service payant (XAF par défaut) ajouté à une vitrine ; le titre sert à le retrouver. */
async function payant(vitrineId: string, titre: string, prix: number, devise = 'XAF', surcharges: Parameters<typeof insertService>[1] = {}) {
  return insertService(vitrineId, { titre, tarif: 'payant', prixMontant: prix, prixDevise: devise, paiementMode: 'sur_place', ...surcharges })
}
function titres(page: PageServicesExplorerDTO): string[] {
  return page.services.map((s) => s.titre)
}

describe('API Explorer : réalisations de l’accueil', () => {
  it('should show an active realisation with an image of a visible vitrine, linked to its author, and nothing when there is none', async () => {
    expect((await accueil()).realisations).toEqual([])
    const v = await creerVitrineExplorable({ username: 'dr-r' })
    const r = await realisationAvecImage(v.id, v.userId, { slug: 'pont-du-wouri', titre: 'Pont du Wouri' })
    const liste = (await accueil()).realisations
    expect(liste).toHaveLength(1)
    expect(liste[0]).toMatchObject({
      slug: 'pont-du-wouri',
      titre: 'Pont du Wouri',
      vitrine: { username: 'dr-r', nomAffiche: expect.stringContaining('Cabrel'), metier: 'Cardiologue', ville: 'Douala' },
    })
    expect(liste[0]?.image.url).toMatch(/^\/medias\//)
    expect(r.actif).toBe(true)
  })

  it('should hide an inactive realisation, one without image, and one of a vitrine that is not visible', async () => {
    const v = await creerVitrineExplorable({ username: 'dr-ok' })
    await realisationAvecImage(v.id, v.userId, { titre: 'Inactive', actif: false })
    await insertRealisation(v.id, { titre: 'Sans image' })
    const cachee = await creerVitrineExplorable({ username: 'dr-cachee', publiee: false })
    await realisationAvecImage(cachee.id, cachee.userId, { titre: 'D’une vitrine cachée' })
    const horsExplorer = await creerVitrineExplorable({ username: 'dr-exclue', excluLe: new Date(Date.now() - 1000) })
    await realisationAvecImage(horsExplorer.id, horsExplorer.userId, { titre: 'D’une vitrine exclue' })
    expect((await accueil()).realisations).toEqual([])
  })

  it('should keep at most 2 realisations per vitrine, the newest first, and never leak a contact', async () => {
    const v = await creerVitrineExplorable()
    for (let i = 0; i < EXPLORER_REALISATIONS_ACCUEIL + 2; i++) {
      await realisationAvecImage(v.id, v.userId, { titre: `R${i}`, createdAt: new Date(Date.now() - (100 - i) * 60_000) })
    }
    const liste = (await accueil()).realisations
    expect(liste.map((r) => r.titre)).toEqual(['R9', 'R8'])
    expect(JSON.stringify(liste)).not.toMatch(/secret-contact|\+237/)
  })

  it('should interleave vitrines and cap the row at 8', async () => {
    for (let n = 0; n < 6; n++) {
      const v = await creerVitrineExplorable({ username: `inter-${n}` })
      for (let i = 0; i < 3; i++) await realisationAvecImage(v.id, v.userId, { titre: `V${n}R${i}`, createdAt: new Date(Date.now() - (n * 10 + i) * 60_000) })
    }
    const liste = (await accueil()).realisations
    expect(liste).toHaveLength(EXPLORER_REALISATIONS_ACCUEIL)
    for (let i = 1; i < liste.length; i++) expect(liste[i]?.vitrine.username).not.toBe(liste[i - 1]?.vitrine.username)
    const parVitrine = new Map<string, number>()
    for (const r of liste) parVitrine.set(r.vitrine.username, (parVitrine.get(r.vitrine.username) ?? 0) + 1)
    expect(Math.max(...parVitrine.values())).toBeLessThanOrEqual(ACCUEIL_PAR_VITRINE_MAX)
  })
})

describe('API Explorer : professionnels', () => {
  it('should list the visible vitrines only, with the total and an answer that never holds a contact', async () => {
    await creerVitrineExplorable({ username: 'pro-a', nom: 'Abega' })
    await creerVitrineExplorable({ username: 'pro-cachee', publiee: false })
    await creerVitrineExplorable({ username: 'pro-sans-photo', photo: false })
    const reponse = await appelerExplorer('professionnels')
    expect(reponse.status).toBe(200)
    expect(reponse.entetes['cache-control']).toBe('public, max-age=10')
    expect(reponse.corps).toMatchObject({ total: 1, page: 1, pages: 1 })
    expect((reponse.corps as PageProfessionnelsExplorerDTO).vitrines.map((c) => c.username)).toEqual(['pro-a'])
    expect(JSON.stringify(reponse.corps)).not.toMatch(/secret-contact|\+237/)
  })

  it('should sort by name (case and accents ignored) by default, then by username', async () => {
    await creerVitrineExplorable({ username: 'pro-3', nom: 'Zamba' })
    await creerVitrineExplorable({ username: 'pro-2', nom: 'Étoga', prenom: 'Marie' })
    await creerVitrineExplorable({ username: 'pro-1', nom: 'abega' })
    await creerVitrineExplorable({ username: 'pro-0', nom: 'Étoga', prenom: 'Marie' })
    expect((await professionnels()).vitrines.map((c) => c.username)).toEqual(['pro-1', 'pro-0', 'pro-2', 'pro-3'])
    expect((await professionnels({ tri: 'nom' })).vitrines.map((c) => c.username)).toEqual(['pro-1', 'pro-0', 'pro-2', 'pro-3'])
  })

  it('should give each line its family-name letter (accents folded, # when not a letter), contiguous and aligned with the lines', async () => {
    await creerVitrineExplorable({ username: 'pro-1', nom: 'Abega' })
    await creerVitrineExplorable({ username: 'pro-2', nom: 'Étoga' })
    await creerVitrineExplorable({ username: 'pro-3', nom: 'Eyenga' })
    await creerVitrineExplorable({ username: 'pro-4', nom: 'Zamba' })
    await creerVitrineExplorable({ username: 'pro-5', nom: '1er' })
    const page = await professionnels()
    expect(page.groupes).toHaveLength(page.vitrines.length)
    expect(page.vitrines.map((c, i) => [c.username, page.groupes[i]])).toEqual([['pro-5', '#'], ['pro-1', 'A'], ['pro-2', 'E'], ['pro-3', 'E'], ['pro-4', 'Z']])
  })

  it('should group by trade label and by city label (null without city is impossible for a visible vitrine)', async () => {
    await creerVitrineExplorable({ username: 'pro-a', metier: 'Avocat', ville: 'Douala', nom: 'Abega' })
    await creerVitrineExplorable({ username: 'pro-b', metier: 'Avocat', ville: 'Douala', nom: 'Bello' })
    await creerVitrineExplorable({ username: 'pro-c', metier: 'Électricien', ville: 'Édéa', nom: 'Cissé' })
    const parMetier = await professionnels({ tri: 'metier' })
    expect(parMetier.groupes).toEqual(['avocat', 'avocat', 'electricien'])
    const parVille = await professionnels({ tri: 'ville' })
    expect(parVille.groupes).toEqual(['douala', 'douala', 'edea'])
  })

  it('should give equal, contiguous keys to spellings that differ only by case or accents', async () => {
    await creerVitrineExplorable({ username: 'pro-a', metier: 'Avocat', ville: 'Édéa', nom: 'Abega' })
    await creerVitrineExplorable({ username: 'pro-b', metier: 'avocat', ville: 'Edea', nom: 'Bello' })
    await creerVitrineExplorable({ username: 'pro-c', metier: 'AVOCAT', ville: 'EDÉA', nom: 'Cissé' })
    await creerVitrineExplorable({ username: 'pro-d', metier: 'Médecin', ville: 'Douala', nom: 'Dupont' })
    const parMetier = await professionnels({ tri: 'metier' })
    expect(parMetier.vitrines.map((c) => c.username)).toEqual(['pro-a', 'pro-b', 'pro-c', 'pro-d'])
    expect(parMetier.groupes).toEqual(['avocat', 'avocat', 'avocat', 'medecin'])
    const parVille = await professionnels({ tri: 'ville' })
    expect(parVille.groupes).toEqual(['douala', 'edea', 'edea', 'edea'])
  })

  it('should sort by trade, then by name', async () => {
    await creerVitrineExplorable({ username: 'pro-c', metier: 'Électricien', nom: 'Bello' })
    await creerVitrineExplorable({ username: 'pro-a', metier: 'avocat', nom: 'Zamba' })
    await creerVitrineExplorable({ username: 'pro-b', metier: 'Avocat', nom: 'Abega' })
    expect((await professionnels({ tri: 'metier' })).vitrines.map((c) => c.username)).toEqual(['pro-b', 'pro-a', 'pro-c'])
  })

  it('should sort by city, accents ignored, then by name', async () => {
    await creerVitrineExplorable({ username: 'pro-c', ville: 'Yaoundé', nom: 'Abega' })
    await creerVitrineExplorable({ username: 'pro-a', ville: 'Douala', nom: 'Zamba' })
    await creerVitrineExplorable({ username: 'pro-b', ville: 'Édéa', nom: 'Bello' })
    await creerVitrineExplorable({ username: 'pro-d', ville: 'Douala', nom: 'Bello' })
    expect((await professionnels({ tri: 'ville' })).vitrines.map((c) => c.username)).toEqual(['pro-d', 'pro-a', 'pro-b', 'pro-c'])
  })

  it('should paginate with the same page size as the other lists, and answer an empty page past the end', async () => {
    for (let i = 0; i < EXPLORER_PAR_PAGE + 1; i++) await creerVitrineExplorable({ username: `pro-${String(i).padStart(2, '0')}`, nom: `Nom${String(i).padStart(2, '0')}` })
    const un = await professionnels()
    expect(un).toMatchObject({ total: EXPLORER_PAR_PAGE + 1, page: 1, pages: 2 })
    expect(un.vitrines).toHaveLength(EXPLORER_PAR_PAGE)
    const deux = await professionnels({ page: '2' })
    expect(deux.vitrines.map((c) => c.username)).toEqual([`pro-${EXPLORER_PAR_PAGE}`])
    const apres = await professionnels({ page: '3' })
    expect(apres).toMatchObject({ vitrines: [], groupes: [], total: EXPLORER_PAR_PAGE + 1, page: 3, pages: 2 })
  })

  it('should answer an empty page 1 when no vitrine is visible', async () => {
    const { facettes, ...page } = await professionnels()
    expect(page).toEqual({ vitrines: [], groupes: [], total: 0, page: 1, pages: 1 })
    expect([...facettes.domaines, ...facettes.lieux].every((f) => f.nombre === 0)).toBe(true)
  })

  it.each([['tri', 'prix'], ['tri', ''], ['page', '0'], ['page', '21'], ['page', 'abc'], ['page', '1.5']])('should answer 422 RECHERCHE_INVALIDE for %s=%s', async (cle, valeur) => {
    expect(await appelerExplorer('professionnels', {}, { [cle]: valeur })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
  })
})

describe('API Explorer : services', () => {
  it('should list active services of visible vitrines with the price as stored, and no price for free or on-quote services', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-s' })
    await db.delete(services).where(eq(services.vitrineId, v.id))
    await insertService(v.id, { titre: 'Gratuit', slug: 'gratuit' })
    await insertService(v.id, { titre: 'Sur devis', slug: 'sur-devis', type: 'devis', tarif: 'devis', dureeMin: null })
    await payant(v.id, 'Payant', 15000, 'XAF', { slug: 'payant', inclus: ['Bilan', 'Compte rendu'], dureeMin: 45 })
    const reponse = await appelerExplorer('services')
    expect(reponse.status).toBe(200)
    expect(reponse.entetes['cache-control']).toBe('public, max-age=10')
    const page = reponse.corps as PageServicesExplorerDTO
    expect(page).toMatchObject({ total: 3, page: 1, pages: 1 })
    const parSlug = Object.fromEntries(page.services.map((s) => [s.slug, s]))
    expect(parSlug['gratuit']).toMatchObject({ tarif: 'gratuit', prixMontant: null, prixDevise: null, dureeMin: 30, inclus: [] })
    expect(parSlug['sur-devis']).toMatchObject({ tarif: 'devis', prixMontant: null, prixDevise: null, dureeMin: null })
    expect(parSlug['payant']).toMatchObject({
      titre: 'Payant', tarif: 'payant', prixMontant: 15000, prixDevise: 'XAF', dureeMin: 45, inclus: ['Bilan', 'Compte rendu'],
      vitrine: { username: 'pro-s', nomAffiche: expect.stringContaining('Cabrel'), metier: 'Cardiologue', ville: 'Douala' },
    })
    expect(parSlug['payant']?.image).toBeNull()
    expect(JSON.stringify(page)).not.toMatch(/secret-contact|\+237|paiement/i)
  })

  it('should give the service image when it has one and null otherwise (never the profile photo)', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-i' })
    await db.delete(services).where(eq(services.vitrineId, v.id))
    const image = await insertMediaRow(v.userId)
    await insertService(v.id, { slug: 'avec', titre: 'Avec image', imageMediaId: image.id })
    await insertService(v.id, { slug: 'sans', titre: 'Sans image' })
    const { services: liste } = await listeServices()
    const images = Object.fromEntries(liste.map((s) => [s.slug, s.image?.id ?? null]))
    expect(images['avec']).toBe(image.id)
    expect(images['sans']).toBeNull()
  })

  it('should stay exhaustive in the full list: no limit per vitrine', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-long' })
    for (let i = 0; i < 5; i++) await insertService(v.id, { slug: `long-${i}`, titre: `Long ${i}` })
    const page = await listeServices()
    expect(page.services.filter((s) => s.vitrine.username === 'pro-long').length).toBeGreaterThan(ACCUEIL_PAR_VITRINE_MAX)
  })

  it('should hide inactive services and services of vitrines that are not visible', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-v' })
    await insertService(v.id, { titre: 'Inactif', actif: false })
    const cachee = await creerVitrineExplorable({ username: 'pro-cachee', publiee: false })
    await insertService(cachee.id, { titre: 'Vitrine cachée' })
    const exclue = await creerVitrineExplorable({ username: 'pro-exclue', excluLe: new Date(Date.now() - 1000) })
    await insertService(exclue.id, { titre: 'Vitrine exclue' })
    const page = await listeServices()
    expect(titres(page)).toEqual(['Consultation'])
    expect(page.total).toBe(1)
  })

  it('should apply the tranche bounds: under 25 000 excludes 25 000, 25 000 to 100 000 includes both, over 100 000 excludes 100 000', async () => {
    const v = await creerVitrineExplorable()
    for (const prix of [24_999, 25_000, 100_000, 100_001]) await payant(v.id, `P${prix}`, prix)
    const dans = async (tranche: string) => titres(await listeServices({ tranche })).sort()
    expect(await dans('moins-25000')).toEqual(['P24999'])
    expect(await dans('25000-100000')).toEqual(['P100000', 'P25000'])
    expect(await dans('plus-100000')).toEqual(['P100001'])
  })

  it('should leave free, on-quote and non-XAF services out of every tranche, but in the unfiltered list', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-t' })
    await db.delete(services).where(eq(services.vitrineId, v.id))
    await insertService(v.id, { titre: 'Gratuit' })
    await insertService(v.id, { titre: 'Devis', type: 'devis', tarif: 'devis', dureeMin: null })
    await payant(v.id, 'Euro', 50, 'EUR')
    await payant(v.id, 'Dollars', 500_000_000, 'USD')
    await payant(v.id, 'Franc', 10_000)
    expect(titres(await listeServices()).sort()).toEqual(['Devis', 'Dollars', 'Euro', 'Franc', 'Gratuit'])
    for (const tranche of ['moins-25000', '25000-100000', 'plus-100000']) {
      const page = await listeServices({ tranche })
      expect(titres(page), tranche).toEqual(tranche === 'moins-25000' ? ['Franc'] : [])
    }
  })

  it('should count the three tranches over every service, whatever the filter', async () => {
    const v = await creerVitrineExplorable()
    for (const prix of [1_000, 24_999, 25_000, 100_000, 100_001]) await payant(v.id, `P${prix}`, prix)
    await payant(v.id, 'Inactif', 5_000, 'XAF', { actif: false })
    await payant(v.id, 'Euro', 5_000, 'EUR')
    const attendu = [{ cle: 'moins-25000', nombre: 2 }, { cle: '25000-100000', nombre: 2 }, { cle: 'plus-100000', nombre: 1 }]
    expect((await listeServices()).tranches).toEqual(attendu)
    const filtree = await listeServices({ tranche: 'plus-100000' })
    expect(filtree.tranches).toEqual(attendu)
    expect(filtree.total).toBe(1)
  })

  it('should return the three tranches at zero when no service is visible', async () => {
    const { facettes, ...page } = await listeServices()
    const tranches = [{ cle: 'moins-25000', nombre: 0 }, { cle: '25000-100000', nombre: 0 }, { cle: 'plus-100000', nombre: 0 }]
    expect(page).toEqual({ services: [], total: 0, page: 1, pages: 1, tranches, rayons: [], gratuits: [] })
    expect(facettes.tranches).toEqual(tranches)
    expect([...facettes.domaines, ...facettes.lieux].every((f) => f.nombre === 0)).toBe(true)
  })

  it('should describe the professional of a service (portrait, country, recognised town) and its domain, never a private field', async () => {
    const rattachee = await creerVitrineExplorable({ username: 'pro-rattachee' })
    await creerVitrineExplorable({ username: 'pro-libre', metierId: null, villeId: null, ville: 'Edéa' })
    const parPro = Object.fromEntries((await listeServices()).services.map((s) => [s.vitrine.username, s]))
    const [ligne] = await db.select({ photo: vitrines.photoMediaId }).from(vitrines).where(eq(vitrines.id, rattachee.id))
    expect(parPro['pro-rattachee']).toMatchObject({ vitrine: { pays: 'CM', villeSlug: 'douala', photo: { id: ligne?.photo } }, domaine: { slug: 'sante' } })
    expect(parPro['pro-libre']).toMatchObject({ vitrine: { pays: 'CM', villeSlug: null, ville: 'Edéa' }, domaine: null })
    expect(JSON.stringify(parPro)).not.toMatch(/secret-contact|\+237/i)
  })

  it('should give one shelf per domain on the unfiltered first page only: bounded, at most two services per vitrine, exact count', async () => {
    for (let i = 0; i < 4; i++) {
      const v = await creerVitrineExplorable({ username: `sante-${i}` })
      for (let j = 0; j < 3; j++) await insertService(v.id, { slug: `extra-${j}`, titre: `Extra ${j}` })
    }
    await creerVitrineExplorable({ username: 'juriste', metierId: 'cat-avocat' })
    await creerVitrineExplorable({ username: 'sans-domaine', metierId: null })
    const exclue = await creerVitrineExplorable({ username: 'exclue', metierId: 'cat-photographe', excluLe: new Date(Date.now() - 1000) })
    await insertService(exclue.id, { titre: 'Jamais vu' })

    const page = await listeServices()
    const rayons = Object.fromEntries((page.rayons ?? []).map((r) => [r.slug, r]))
    expect(Object.keys(rayons).sort()).toEqual(['droit-justice', 'sante'])
    expect(rayons['sante']).toMatchObject({ nombre: 16 })
    expect(rayons['sante']?.services).toHaveLength(RAYON_SERVICES_MAX)
    const parVitrine = new Map<string, number>()
    for (const s of rayons['sante']?.services ?? []) parVitrine.set(s.vitrine.username, (parVitrine.get(s.vitrine.username) ?? 0) + 1)
    expect(Math.max(...parVitrine.values())).toBeLessThanOrEqual(RAYON_PAR_VITRINE_MAX)
    // Les quatre vitrines du domaine passent avant qu'une seule y revienne.
    expect(parVitrine.size).toBe(4)
    expect(rayons['droit-justice']?.services.map((s) => s.vitrine.username)).toEqual(['juriste'])
    expect((await listeServices({ tranche: 'moins-25000' })).rayons).toBeUndefined()
  })

  it('should put illustrated services first in a shelf, and list free services apart', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-image' })
    await db.delete(services).where(eq(services.vitrineId, v.id))
    for (let i = 0; i < SERVICES_GRATUITS_MAX + 1; i++) await insertService(v.id, { slug: `gratuit-${i}`, titre: `Gratuit ${i}` })
    const image = await insertMediaRow(v.userId)
    await payant(v.id, 'Avec image', 9_000, 'XAF', { slug: 'avec-image', imageMediaId: image.id })
    const page = await listeServices()
    expect(page.rayons?.[0]?.services[0]?.slug).toBe('avec-image')
    expect(page.rayons?.[0]?.services).toHaveLength(RAYON_PAR_VITRINE_MAX)
    expect(page.gratuits).toHaveLength(SERVICES_GRATUITS_MAX)
    expect(page.gratuits?.every((s) => s.tarif === 'gratuit')).toBe(true)
  })

  it('should sort by price both ways, comparable prices first, then the other currencies, then free and on-quote', async () => {
    const v = await creerVitrineExplorable()
    await db.delete(services).where(eq(services.vitrineId, v.id))
    await insertService(v.id, { titre: 'Gratuit' })
    await payant(v.id, 'Cher', 90_000)
    await payant(v.id, 'Euro', 50, 'EUR')
    await payant(v.id, 'Bon marché', 5_000)
    expect(titres(await listeServices({ tri: 'prix-asc' }))).toEqual(['Bon marché', 'Cher', 'Euro', 'Gratuit'])
    expect(titres(await listeServices({ tri: 'prix-desc' }))).toEqual(['Cher', 'Bon marché', 'Euro', 'Gratuit'])
  })

  it('should sort the latest first by default', async () => {
    const v = await creerVitrineExplorable()
    await db.delete(services).where(eq(services.vitrineId, v.id))
    const maintenant = Date.now()
    await insertService(v.id, { titre: 'Ancien', createdAt: new Date(maintenant - 3_000) })
    await insertService(v.id, { titre: 'Récent', createdAt: new Date(maintenant - 1_000) })
    await insertService(v.id, { titre: 'Milieu', createdAt: new Date(maintenant - 2_000) })
    expect(titres(await listeServices())).toEqual(['Récent', 'Milieu', 'Ancien'])
    expect(titres(await listeServices({ tri: 'recents' }))).toEqual(['Récent', 'Milieu', 'Ancien'])
  })

  it('should paginate and answer 404 past the last page, like the lists of places', async () => {
    const v = await creerVitrineExplorable()
    for (let i = 0; i < EXPLORER_PAR_PAGE; i++) await insertService(v.id, { titre: `S${i}` })
    const un = await listeServices()
    expect(un).toMatchObject({ total: EXPLORER_PAR_PAGE + 1, page: 1, pages: 2 })
    expect(un.services).toHaveLength(EXPLORER_PAR_PAGE)
    const deux = await listeServices({ page: '2' })
    expect(deux.services).toHaveLength(1)
    expect(deux.rayons).toBeUndefined()
    expect(await appelerExplorer('services', {}, { page: '3' })).toMatchObject({ status: 404, code: 'SERVICE_INTROUVABLE' })
  })

  it.each([['tranche', '25000'], ['tranche', ''], ['tri', 'prix'], ['page', '0'], ['page', '21'], ['page', 'x']])('should answer 422 RECHERCHE_INVALIDE for %s=%s', async (cle, valeur) => {
    expect(await appelerExplorer('services', {}, { [cle]: valeur })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
  })
})

describe('API Explorer : plafond de pagination et sitemap', () => {
  it('should cap pages at the last reachable page: 600 services give 20 pages, page 20 answers, page 21 is a 422', async () => {
    const v = await creerVitrineExplorable()
    await db.insert(services).values(Array.from({ length: 599 }, (_, i) => ({
      id: `svc-${i}`, vitrineId: v.id, slug: `s-${i}`, titre: `S${i}`, type: 'rdv', dureeMin: 30, tarif: 'gratuit',
    })))
    const vingt = await listeServices({ page: '20' })
    expect(vingt).toMatchObject({ total: 600, page: 20, pages: 20 })
    expect(vingt.services).toHaveLength(EXPLORER_PAR_PAGE)
    expect(await appelerExplorer('services', {}, { page: '21' })).toMatchObject({ status: 422, code: 'RECHERCHE_INVALIDE' })
  })

  it('should compute the tranches on page 1 only (empty on the next pages)', async () => {
    const v = await creerVitrineExplorable()
    for (let i = 0; i < EXPLORER_PAR_PAGE; i++) await payant(v.id, `P${i}`, 1_000)
    expect((await listeServices()).tranches[0]).toEqual({ cle: 'moins-25000', nombre: EXPLORER_PAR_PAGE })
    const deux = await listeServices({ page: '2' })
    expect(deux.services).toHaveLength(1)
    expect(deux.tranches).toEqual([])
  })

  it('should list /explorer/professionnels and /explorer/services in the sitemap only from the indexing threshold, with a coherent lastmod', async () => {
    const urls = async () => ((await appelerExplorer('sitemap')).corps as { urls: Array<{ loc: string, lastmod: string }> }).urls
    for (let i = 0; i < EXPLORER_SEUIL_INDEXATION - 1; i++) await creerVitrineExplorable({ username: `pro-${i}` })
    await viderCompteurs()
    expect((await urls()).map((u) => u.loc)).not.toEqual(expect.arrayContaining([EXPLORER_CHEMIN_PROFESSIONNELS]))
    expect((await urls()).map((u) => u.loc)).not.toContain(EXPLORER_CHEMIN_SERVICES)
    const dernier = await creerVitrineExplorable({ username: 'pro-dernier', updatedAt: new Date('2030-01-02T03:04:05.000Z') })
    await db.update(services).set({ updatedAt: new Date('2030-02-03T04:05:06.000Z') }).where(eq(services.vitrineId, dernier.id))
    await viderCompteurs()
    const liste = await urls()
    expect(liste.find((u) => u.loc === EXPLORER_CHEMIN_PROFESSIONNELS)?.lastmod).toBe('2030-01-02T03:04:05.000Z')
    expect(liste.find((u) => u.loc === EXPLORER_CHEMIN_SERVICES)?.lastmod).toBe('2030-02-03T04:05:06.000Z')
  })
})

describe('API Explorer : protections des nouvelles routes', () => {
  it('should share the per-address limit and never limit an internal call', async () => {
    const ip = { ip: '203.0.113.77' }
    for (let i = 0; i < EXPLORER_LIMITE_PAR_MINUTE; i++) expect((await appelerExplorer('professionnels', {}, {}, ip)).status).toBe(200)
    expect((await appelerExplorer('professionnels', {}, {}, ip)).status).toBe(429)
    expect((await appelerExplorer('services', {}, {}, ip)).status).toBe(429)
    for (let i = 0; i < EXPLORER_LIMITE_PAR_MINUTE + 5; i++) expect((await appelerExplorer('services')).status).toBe(200)
  })

  it('should answer the uniform 404 when EXPLORER_PUBLIC is off, and pass when it is on', async () => {
    const { default: middleware } = await import('../../server/middleware/explorer-ferme')
    const chemins = ['/api/explorer/professionnels?tri=ville', '/api/explorer/services?tranche=plus-100000', '/api/explorer/accueil']
    for (const chemin of chemins) expect(await appeler(middleware, fakeEvent({ url: chemin })), chemin).toMatchObject({ status: 200 })
    etat.ouvert = false
    for (const chemin of chemins) expect(await appeler(middleware, fakeEvent({ url: chemin })), chemin).toMatchObject({ status: 404 })
  })

  it('should keep a vitrine out when it loses visibility, with no stale answer (no cache layer)', async () => {
    const v = await creerVitrineExplorable({ username: 'pro-bascule' })
    expect((await professionnels()).total).toBe(1)
    await db.update(vitrines).set({ publieeLe: null }).where(eq(vitrines.id, v.id))
    expect((await professionnels()).total).toBe(0)
    expect((await listeServices()).total).toBe(0)
  })
})
