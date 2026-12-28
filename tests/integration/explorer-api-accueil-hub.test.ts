import { beforeEach, describe, expect, it } from 'vitest'
import { ACCUEIL_PAR_VITRINE_MAX, FICHE_REALISATIONS_MAX, FICHE_SERVICES_MAX } from '../../shared/dto/explorer'
import type { AccueilExplorerDTO, PageProfessionnelsExplorerDTO } from '../../shared/dto/explorer'
import { EXPLORER_SERVICES_ACCUEIL, EXPLORER_VOISINES } from '../../shared/explorer-besoins'
import { lireALaUne } from '../../server/services/explorer/a-la-une'
import { insertMediaRow, insertRealisation, insertService } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'

beforeEach(viderCompteurs)

async function accueil(): Promise<AccueilExplorerDTO> {
  return (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
}
async function professionnels(): Promise<PageProfessionnelsExplorerDTO> {
  return (await appelerExplorer('professionnels')).corps as PageProfessionnelsExplorerDTO
}
async function realisationAvecImage(vitrineId: string, userId: string, surcharges: Parameters<typeof insertRealisation>[1] = {}) {
  const image = await insertMediaRow(userId)
  return insertRealisation(vitrineId, { imageMediaId: image.id, ...surcharges })
}

describe('Explorer accueil : besoins et sélections', () => {
  it('should expose a besoin or a selection only when a visible vitrine answers it, with the real count', async () => {
    await creerVitrineExplorable({ username: 'dr-cardio' })
    await viderCompteurs()
    const sante = await accueil()
    expect(sante.besoins.map((b) => b.slug)).toEqual(['prendre-soin-de-ma-sante'])
    expect(sante.besoins[0]).toMatchObject({ nombre: 1, domaineSlug: 'sante', visuel: 'medecin-cabinet', icone: 'ph:stethoscope' })
    expect(sante.selections).toEqual([])

    await creerVitrineExplorable({ username: 'photo-un', metierId: 'cat-photographe', metier: 'Photographe' })
    await creerVitrineExplorable({ username: 'photo-deux', metierId: 'cat-photographe', metier: 'Photographe' })
    await viderCompteurs()
    const apres = await accueil()
    expect(apres.besoins.find((b) => b.slug === 'organiser-un-evenement')).toMatchObject({ nombre: 2 })
    expect(apres.selections.map((s) => [s.slug, s.nombre])).toEqual([['lancer-sa-boutique', 2], ['se-marier-sereinement', 2]])
    expect(apres.selections[0]?.metiers).toEqual([{ slug: 'photographe', libelle: 'Photographe' }])
  })

  it('should not count a vitrine that is not visible', async () => {
    await creerVitrineExplorable({ username: 'cachee', photo: false })
    await viderCompteurs()
    const a = await accueil()
    expect(a.besoins).toEqual([])
    expect(a.selections).toEqual([])
  })
})

describe('Explorer accueil : À la une et voisines', () => {
  it('should be null / empty without any visible vitrine that has a realisation', async () => {
    expect((await accueil()).aLaUne).toBeNull()
    await creerVitrineExplorable({ username: 'sans-realisation' })
    const a = await accueil()
    expect(a.aLaUne).toBeNull()
    expect(a.voisines).toEqual([])
  })

  it('should pick a vitrine with a realisation and give no neighbour with fewer than 3 vitrines in total', async () => {
    const v = await creerVitrineExplorable({ username: 'une-seule' })
    await realisationAvecImage(v.id, v.userId, { titre: 'Pont' })
    expect((await accueil()).aLaUne?.username).toBe('une-seule')
    expect((await accueil()).voisines).toEqual([])
    const w = await creerVitrineExplorable({ username: 'deux' })
    await realisationAvecImage(w.id, w.userId)
    const a = await accueil()
    expect(a.aLaUne).not.toBeNull()
    expect(a.voisines).toEqual([])
  })

  it('should add two other fiches from 3 vitrines, ignore a realisation without image or inactive, and be stable within a day', async () => {
    const trois = []
    for (let i = 0; i < 3; i++) trois.push(await creerVitrineExplorable({ username: `trio-${i}` }))
    // Seule la dernière a une vraie réalisation ; les autres n'ont qu'une inactive ou sans image : jamais « À la une ».
    await insertRealisation(trois[0]!.id, { titre: 'Sans image' })
    await realisationAvecImage(trois[1]!.id, trois[1]!.userId, { actif: false })
    await realisationAvecImage(trois[2]!.id, trois[2]!.userId, { titre: 'Visible' })
    const a = await accueil()
    expect(a.aLaUne?.username).toBe('trio-2')
    expect(a.voisines).toHaveLength(EXPLORER_VOISINES)
    expect(a.voisines.map((v) => v.username).sort()).toEqual(['trio-0', 'trio-1'])
    expect(await accueil()).toEqual(a)
  })

  it('should rotate deterministically per UTC day', async () => {
    for (let i = 0; i < 6; i++) {
      const v = await creerVitrineExplorable({ username: `rot-${i}` })
      await realisationAvecImage(v.id, v.userId)
    }
    const maintenant = new Date('2030-03-01T10:00:00Z')
    const jours = Array.from({ length: 12 }, (_, i) => `2030-03-${String(i + 1).padStart(2, '0')}`)
    const choix = []
    for (const jour of jours) choix.push((await lireALaUne(maintenant, jour)).aLaUne?.username)
    expect(new Set(choix).size).toBeGreaterThan(1)
    expect((await lireALaUne(maintenant, jours[0]!)).aLaUne?.username).toBe(choix[0])
  })
})

describe('Explorer accueil : services récents', () => {
  it('should keep at most 2 recent active services per vitrine, newest first, without inactive ones', async () => {
    const v = await creerVitrineExplorable({ username: 'serv' })
    for (let i = 0; i < 6; i++) await insertService(v.id, { slug: `s-${i}`, titre: `S${i}`, createdAt: new Date(Date.now() - (100 - i) * 60_000) })
    await insertService(v.id, { titre: 'Inactif', actif: false, createdAt: new Date() })
    const liste = (await accueil()).services
    expect(liste.map((s) => s.titre)).toEqual(['Consultation', 'S5'])
  })

  it('should interleave vitrines, cap the row at 12 and never chain two services of a same vitrine', async () => {
    for (let n = 0; n < 8; n++) {
      const v = await creerVitrineExplorable({ username: `ent-${n}` })
      for (let i = 0; i < 3; i++) await insertService(v.id, { slug: `e-${i}`, titre: `V${n}S${i}`, createdAt: new Date(Date.now() - (n * 10 + i) * 60_000) })
    }
    const liste = (await accueil()).services
    expect(liste).toHaveLength(EXPLORER_SERVICES_ACCUEIL)
    for (let i = 1; i < liste.length; i++) expect(liste[i]?.vitrine.username).not.toBe(liste[i - 1]?.vitrine.username)
    const parVitrine = new Map<string, number>()
    for (const s of liste) parVitrine.set(s.vitrine.username, (parVitrine.get(s.vitrine.username) ?? 0) + 1)
    expect(Math.max(...parVitrine.values())).toBeLessThanOrEqual(ACCUEIL_PAR_VITRINE_MAX)
  })

  it('should answer image null for a service without its own image, and its image otherwise', async () => {
    const v = await creerVitrineExplorable({ username: 'img' })
    const image = await insertMediaRow(v.userId)
    await insertService(v.id, { slug: 'avec', titre: 'Avec', imageMediaId: image.id, createdAt: new Date(Date.now() + 60_000) })
    const liste = (await accueil()).services
    expect(liste.find((s) => s.slug === 'avec')?.image?.id).toBe(image.id)
    expect(liste.find((s) => s.titre === 'Consultation')?.image).toBeNull()
  })
})

describe('Explorer professionnels : fiches', () => {
  it('should bound realisations and services per fiche, skip inactive and imageless ones, and never leak private data', async () => {
    const v = await creerVitrineExplorable({ username: 'fiche', email: 'prive@example.test', telephone: '+237699999999', whatsapp: '+237688888888' })
    for (let i = 0; i < 4; i++) await realisationAvecImage(v.id, v.userId, { titre: `R${i}`, ordre: i })
    await realisationAvecImage(v.id, v.userId, { titre: 'Inactive', actif: false, ordre: 0 })
    await insertRealisation(v.id, { titre: 'Sans image', ordre: 0 })
    await insertService(v.id, { titre: 'Inactif', actif: false, ordre: 0 })
    await insertService(v.id, { titre: 'Payant', tarif: 'payant', prixMontant: 15000, prixDevise: 'XAF', paiementMode: 'sur_place', ordre: 1 })
    await insertService(v.id, { titre: 'Devis', type: 'devis', tarif: 'devis', dureeMin: null, ordre: 2 })
    const autre = await creerVitrineExplorable({ username: 'autre' })
    const page = await professionnels()
    const fiche = page.vitrines.find((f) => f.username === 'fiche')
    expect(fiche?.realisations.map((r) => r.titre)).toEqual(['R0', 'R1'])
    expect(fiche?.realisations).toHaveLength(FICHE_REALISATIONS_MAX)
    // Ordre de la vitrine : le service de la fabrique (ordre 0), puis « Payant » (ordre 1) ; « Devis » dépasse la borne, « Inactif » est écarté.
    expect(fiche?.services.map((s) => s.titre)).toEqual(['Consultation', 'Payant'])
    expect(fiche?.services).toHaveLength(FICHE_SERVICES_MAX)
    expect(fiche?.services.find((s) => s.titre === 'Payant')).toEqual({ titre: 'Payant', tarif: 'payant', prixMontant: 15000, prixDevise: 'XAF' })
    expect(page.vitrines.find((f) => f.username === autre.username)?.realisations).toEqual([])
    expect(page.groupes).toHaveLength(page.vitrines.length)
    const brut = JSON.stringify(page)
    for (const secret of ['prive@example.test', '+237699999999', '+237688888888', 'emailContact', 'telephone', 'whatsapp']) expect(brut).not.toContain(secret)
    expect(Object.keys(fiche ?? {}).sort()).toEqual(['accroche', 'domaine', 'metier', 'nomAffiche', 'photo', 'realisations', 'services', 'username', 'ville'])
  })
})
