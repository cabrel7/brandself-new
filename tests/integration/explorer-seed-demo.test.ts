import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { and, eq, like } from 'drizzle-orm'
import { db } from '../../server/utils/db'
import { explorerCategories, explorerVilles, medias, pays, realisations, services, users, vitrines } from '../../shared/db/schema'
import type { AccueilExplorerDTO, PageListeDTO, PageProfessionnelsExplorerDTO, PageServicesExplorerDTO, RechercheDTO } from '../../shared/dto/explorer'
import {
  DOMAINE_EMAIL_DEMO, OPTION_PRODUCTION, PREFIXE_ID_DEMO, PREFIXE_USERNAME_DEMO, compterComptesReels, creerDemo, verifierBaseDeDeveloppement, verifierGardeFou, viderDemo,
} from '../../server/db/seed-explorer-demo'
import { PROFESSIONNELS_DEMO } from '../../server/db/seed-explorer-demo-donnees'
import { createUser } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, fermerPays, rouvrirPays, viderCompteurs } from './explorer-api-support'
import { fichiersSous, mediasDir } from './support/disque'

const NB_VITRINES = PROFESSIONNELS_DEMO.length
/** Le seed encode plusieurs centaines d'images (3 variantes chacune). */
const DELAI_SEED_MS = 300_000
const DOMAINES = 13
const VITRINES_PAR_DOMAINE_MIN = 2
const NB_SERVICES = PROFESSIONNELS_DEMO.reduce((n, p) => n + p.services.length, 0)
const NB_REALISATIONS = PROFESSIONNELS_DEMO.reduce((n, p) => n + p.realisations.length, 0)
// photo + image de chaque service + image de chaque réalisation
const NB_MEDIAS = NB_VITRINES + NB_SERVICES + NB_REALISATIONS

async function lignesDemo() {
  const [u, v, s, r, m] = await Promise.all([
    db.$count(users, like(users.id, `${PREFIXE_ID_DEMO}%`)),
    db.$count(vitrines, like(vitrines.username, `${PREFIXE_USERNAME_DEMO}%`)),
    db.$count(services, like(services.id, `${PREFIXE_ID_DEMO}%`)),
    db.$count(realisations, like(realisations.id, `${PREFIXE_ID_DEMO}%`)),
    db.$count(medias, like(medias.userId, `${PREFIXE_ID_DEMO}%`)),
  ])
  return { utilisateurs: u, vitrines: v, services: s, realisations: r, medias: m }
}

beforeEach(async () => {
  await viderDemo()
  // Ouverte par la migration 0041 et rétablie par explorer-api-support ; `rouvrirPays` garantit l'état et vide aussi les compteurs.
  await rouvrirPays('FR')
}, DELAI_SEED_MS)
afterEach(async () => {
  await viderDemo()
}, DELAI_SEED_MS)

// Une création complète encode ~340 images (≈ 40 s sur un poste lent) : deux créations seulement, une pour ce qui est créé, une pour le vidage.
describe('seed de démonstration d’Explorer', () => {
  it('should create visible vitrines that fill the hub, the 13 domains and the 7 countries, and create nothing more on a second run', async () => {
    const cree = await creerDemo()
    expect(cree).toEqual({ utilisateurs: NB_VITRINES, vitrines: NB_VITRINES, services: NB_SERVICES, realisations: NB_REALISATIONS, medias: NB_MEDIAS })
    expect(await lignesDemo()).toEqual(cree)
    await viderCompteurs()

    const pros = (await appelerExplorer('professionnels')).corps as PageProfessionnelsExplorerDTO
    expect(NB_VITRINES).toBeGreaterThanOrEqual(44)
    expect(pros.total).toBe(NB_VITRINES)
    expect(pros.vitrines.every((f) => f.photo.url.startsWith('/medias/') && f.services.length >= 1)).toBe(true)
    const accueil = (await appelerExplorer('accueil')).corps as AccueilExplorerDTO
    expect(accueil.besoins).toHaveLength(9)
    expect(accueil.aLaUne?.realisations.length).toBeGreaterThanOrEqual(1)
    expect(accueil.voisines).toHaveLength(2)
    expect(accueil.services.length).toBeGreaterThan(5)
    expect(accueil.selections.length).toBe(4)
    expect(JSON.stringify(accueil) + JSON.stringify(pros)).not.toContain(DOMAINE_EMAIL_DEMO)

    const [une] = await db.select({ email: vitrines.emailContact, tel: vitrines.telephone, wa: vitrines.whatsapp }).from(vitrines).where(eq(vitrines.username, 'demo-yannick'))
    expect(une).toEqual({ email: null, tel: null, wa: null })

    // Domaines, pays et villes.
    expect(accueil.domaines).toHaveLength(DOMAINES)
    expect(accueil.domaines.filter((d) => d.nombre < VITRINES_PAR_DOMAINE_MIN)).toEqual([])
    const parPays = accueil.lieux.filter((l) => l.ville === null && l.nombre > 0).map((l) => l.pays)
    expect(parPays.sort()).toEqual(['BJ', 'CG', 'CI', 'CM', 'FR', 'GA', 'SN'])
    const france = (await appelerExplorer('lieux-pays', { pays: 'fr' })).corps as PageListeDTO
    expect(france.enfants.filter((e) => e.nombre > 0).map((e) => e.slug)).toEqual(expect.arrayContaining(['paris', 'lyon']))

    // Rattachement complet : toutes ont leur ville ; seuls les métiers absents de la taxonomie (déclarés `null`) restent sans catégorie.
    const lignes = await db.select({ metier: explorerCategories.slug, ville: explorerVilles.slug }).from(vitrines)
      .leftJoin(explorerCategories, eq(explorerCategories.id, vitrines.explorerMetierId)).leftJoin(explorerVilles, eq(explorerVilles.id, vitrines.explorerVilleId))
      .where(like(vitrines.username, `${PREFIXE_USERNAME_DEMO}%`))
    expect(lignes.filter((l) => l.ville === null)).toEqual([])
    expect(lignes.filter((l) => l.metier === null)).toHaveLength(PROFESSIONNELS_DEMO.filter((p) => p.metierSlug === null).length)

    const prix = await db.selectDistinct({ pays: vitrines.pays, devise: services.prixDevise }).from(services).innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
      .where(and(like(services.id, `${PREFIXE_ID_DEMO}%`), eq(services.tarif, 'payant')))
    expect(prix.every((p) => p.devise === (p.pays === 'FR' ? 'EUR' : 'XAF'))).toBe(true)
    // Un prix en euros est stocké en centimes (unité mineure), un prix en francs tel quel.
    const parisien = PROFESSIONNELS_DEMO.find((p) => p.pays === 'FR')!
    const service = parisien.services.find((s) => s.prix !== null && s.prix > 0)!
    const [enBase] = await db.select({ montant: services.prixMontant }).from(services).where(eq(services.id, `${PREFIXE_ID_DEMO}service-${parisien.id}-${service.cle}`))
    expect(enBase?.montant).toBe(service.prix! * 100)

    const page = (await appelerExplorer('services')).corps as PageServicesExplorerDTO
    expect(page.total).toBe(NB_SERVICES)
    expect(page.services.every((s) => s.image !== null)).toBe(true)
    expect(page.tranches.every((t) => t.nombre > 0)).toBe(true)

    // Les quatre recherches relevées par la revue : le bon lieu, le bon métier d'abord.
    const chercher = async (q: string) => (await appelerExplorer('recherche', {}, { q })).corps as RechercheDTO
    const plombier = await chercher('plombier Abidjan')
    expect(plombier).toMatchObject({ total: 0, sansResultatLocal: true })
    expect(plombier.ailleurs[0]?.username).toBe('demo-landry')
    const photographe = await chercher('photographe à Douala')
    expect(photographe.resultats[0]?.username).toBe('demo-yannick')
    expect(photographe.resultats.every((c) => c.ville === 'Douala')).toBe(true)
    const photographes = (await chercher('photographe')).resultats
    expect(photographes.slice(0, 2).map((c) => c.metier).sort()).toEqual(['Photographe', 'Photographe de mariage'])
    expect(photographes.every((c) => c.serviceCorrespondant !== undefined && c.realisationVignette !== undefined)).toBe(true)
    expect((await chercher('coiffeuse')).resultats[0]?.metier).toBe('Coiffeuse')
    const metier = (await appelerExplorer('categories', { slug: 'photographe' })).corps as PageListeDTO
    expect(metier.vitrines[0]?.metier).toMatch(/^Photographe/)

    // Rejeu : rien de créé, rien en double.
    const secondeFois = await creerDemo()
    expect(secondeFois).toEqual({ utilisateurs: 0, vitrines: 0, services: 0, realisations: 0, medias: 0 })
    expect(await lignesDemo()).toEqual(cree)
  }, DELAI_SEED_MS)

  /** Référentiel des lieux (migrations 0039 et 0041) : le seed le lit et n'y écrit jamais. */
  const referentiel = async () => ({
    villes: await db.select().from(explorerVilles).orderBy(explorerVilles.id),
    pays: await db.select().from(pays).orderBy(pays.code),
  })

  it('should refuse to run, creating nothing, when a country of the demo is closed or one of its cities is missing', async () => {
    await fermerPays('FR')
    await expect(creerDemo()).rejects.toThrow(/FR\/lyon.*FR\/paris/)
    await rouvrirPays('FR')
    await db.update(explorerVilles).set({ actif: false }).where(eq(explorerVilles.id, 'ville-fr-lyon'))
    try {
      await expect(creerDemo()).rejects.toThrow(/: FR\/lyon\./)
    } finally {
      await db.update(explorerVilles).set({ actif: true }).where(eq(explorerVilles.id, 'ville-fr-lyon'))
    }
    expect(await lignesDemo()).toEqual({ utilisateurs: 0, vitrines: 0, services: 0, realisations: 0, medias: 0 })
  })

  it('should empty exactly what it created (rows, files) and leave every other row alone, the cities and countries of the migrations included', async () => {
    const intrus = await creerVitrineExplorable({ username: 'demo-vrai-compte' })
    // Même préfixe d'identifiant, mais pas l'adresse réservée : jamais supprimé.
    const faux = await createUser({ id: `${PREFIXE_ID_DEMO}intrus`, email: 'intrus@example.test' })
    const parisienne = await creerVitrineExplorable({ username: 'vraie-parisienne', pays: 'FR', ville: 'Paris', villeId: 'ville-fr-paris' })
    const reference = await referentiel()
    await creerDemo()
    // Aucune ville en double, aucun pays modifié : les vitrines de démonstration utilisent les villes de la migration.
    expect(await referentiel()).toEqual(reference)
    const parisiens = await db.$count(vitrines, and(like(vitrines.id, `${PREFIXE_ID_DEMO}%`), eq(vitrines.explorerVilleId, 'ville-fr-paris')))
    expect(parisiens).toBe(PROFESSIONNELS_DEMO.filter((p) => p.villeSlug === 'paris').length)
    expect(await fichiersSous(mediasDir())).toSatisfy((f: string[]) => f.some((chemin) => chemin.includes(`${PREFIXE_ID_DEMO}yannick`)))

    const supprime = await viderDemo()
    expect(supprime).toEqual({ utilisateurs: NB_VITRINES, vitrines: NB_VITRINES, services: NB_SERVICES, realisations: NB_REALISATIONS, medias: NB_MEDIAS })
    // Restent : le faux compte (même préfixe d'identifiant) et la vitrine d'un vrai compte nommée « demo-… ».
    expect(await lignesDemo()).toEqual({ utilisateurs: 1, vitrines: 1, services: 0, realisations: 0, medias: 0 })
    expect((await fichiersSous(mediasDir())).filter((chemin) => chemin.includes(`${PREFIXE_ID_DEMO}yannick`))).toEqual([])
    expect(await db.$count(vitrines, eq(vitrines.id, intrus.id))).toBe(1)
    expect(await db.$count(users, eq(users.id, faux.id))).toBe(1)
    // La vraie Parisienne garde sa ville, et le référentiel est intact.
    expect(await db.select({ ville: vitrines.explorerVilleId }).from(vitrines).where(eq(vitrines.id, parisienne.id))).toEqual([{ ville: 'ville-fr-paris' }])
    expect(await referentiel()).toEqual(reference)
    expect(await viderDemo()).toEqual({ utilisateurs: 0, vitrines: 0, services: 0, realisations: 0, medias: 0 })
    expect(await referentiel()).toEqual(reference)
  }, DELAI_SEED_MS)
})

describe('garde-fou du seed de démonstration', () => {
  const local = 'postgres://brandself:secret@localhost:5432/brandself'

  it.each([
    ['localhost', local],
    ['127.0.0.1', 'postgres://u:p@127.0.0.1:5432/db'],
    ['::1', 'postgres://u:p@[::1]:5432/db'],
  ])('should accept a local base (%s) outside production', (_nom, databaseUrl) => {
    expect(() => verifierGardeFou({ nodeEnv: 'development', databaseUrl, argv: [] })).not.toThrow()
  })

  it('should refuse in production, whatever the base', () => {
    expect(() => verifierGardeFou({ nodeEnv: 'production', databaseUrl: local, argv: [] })).toThrow(/production/)
  })

  it.each([
    ['un hôte distant', 'postgres://u:p@db.example.com:5432/db'],
    ['une adresse publique', 'postgres://u:p@203.0.113.7:5432/db'],
    ['une URL illisible', 'pas une url'],
    ['le service postgres de docker compose (hôte de la production)', 'postgres://u:p@postgres:5432/db'],
  ])('should refuse %s', (_nom, databaseUrl) => {
    expect(() => verifierGardeFou({ nodeEnv: 'development', databaseUrl, argv: [] })).toThrow(/pas locale/)
  })

  it('should let the explicit option through, and only that one', () => {
    expect(() => verifierGardeFou({ nodeEnv: 'production', databaseUrl: 'postgres://u:p@db.example.com/db', argv: [OPTION_PRODUCTION] })).not.toThrow()
    expect(() => verifierGardeFou({ nodeEnv: 'production', databaseUrl: local, argv: ['--force'] })).toThrow()
  })

  it('should never print the database credentials in its messages', () => {
    try {
      verifierGardeFou({ nodeEnv: 'development', databaseUrl: 'postgres://u:motdepasse@db.example.com/db', argv: [] })
    } catch (erreur) {
      expect(String(erreur)).not.toContain('motdepasse')
    }
  })
})

describe('second verrou : aucun compte à adresse réelle', () => {
  const ID_REEL = 'verrou-compte-reel-test'
  const ID_FICTIF = 'verrou-compte-fictif-test'

  afterEach(async () => {
    await db.delete(users).where(like(users.id, 'verrou-compte-%'))
  })

  it('should count an account with a real-looking address and ignore reserved suffixes', async () => {
    const avant = await compterComptesReels()
    await createUser({ id: ID_FICTIF, email: 'dev@jesuis.pro.test' })
    await createUser({ id: `${ID_FICTIF}-2`, email: `x@${DOMAINE_EMAIL_DEMO}` })
    expect(await compterComptesReels()).toBe(avant)
    await createUser({ id: ID_REEL, email: 'quelquun@gmail.com' })
    expect(await compterComptesReels()).toBe(avant + 1)
  })

  it('should refuse a database that holds a real account, without leaking its address, unless the explicit option is given', async () => {
    await createUser({ id: ID_REEL, email: 'quelquun@gmail.com' })
    const erreur = await verifierBaseDeDeveloppement([]).then(() => null, (e: unknown) => e)
    expect(String(erreur)).toMatch(/compte\(s\) à adresse réelle/)
    expect(String(erreur)).not.toContain('gmail')
    await expect(verifierBaseDeDeveloppement([OPTION_PRODUCTION])).resolves.toBeUndefined()
  })
})
