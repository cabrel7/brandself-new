import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { eq, like } from 'drizzle-orm'
import { db } from '../../server/utils/db'
import { medias, realisations, services, users, vitrines } from '../../shared/db/schema'
import type { AccueilExplorerDTO, PageProfessionnelsExplorerDTO } from '../../shared/dto/explorer'
import {
  DOMAINE_EMAIL_DEMO, OPTION_PRODUCTION, PREFIXE_ID_DEMO, PREFIXE_USERNAME_DEMO, compterComptesReels, creerDemo, verifierBaseDeDeveloppement, verifierGardeFou, viderDemo,
} from '../../server/db/seed-explorer-demo'
import { PROFESSIONNELS_DEMO } from '../../server/db/seed-explorer-demo-donnees'
import { createUser } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'
import { fichiersSous, mediasDir } from './support/disque'

const NB_SERVICES = PROFESSIONNELS_DEMO.reduce((n, p) => n + p.services.length, 0)
const NB_REALISATIONS = PROFESSIONNELS_DEMO.reduce((n, p) => n + p.realisations.length, 0)
// photo + image de chaque service + image de chaque réalisation
const NB_MEDIAS = PROFESSIONNELS_DEMO.length + NB_SERVICES + NB_REALISATIONS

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
  await viderCompteurs()
})
afterEach(async () => {
  await viderDemo()
})

describe('seed de démonstration d’Explorer', () => {
  it('should create the fictitious vitrines, all visible in Explorer, and fill the hub', async () => {
    const cree = await creerDemo()
    expect(cree).toEqual({ utilisateurs: 15, vitrines: 15, services: NB_SERVICES, realisations: NB_REALISATIONS, medias: NB_MEDIAS })
    expect(await lignesDemo()).toEqual(cree)
    await viderCompteurs()

    const pros = (await appelerExplorer('professionnels')).corps as PageProfessionnelsExplorerDTO
    expect(pros.total).toBe(15)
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
  })

  it('should be idempotent: a second run creates nothing and duplicates nothing', async () => {
    const premiere = await creerDemo()
    const secondeFois = await creerDemo()
    expect(secondeFois).toEqual({ utilisateurs: 0, vitrines: 0, services: 0, realisations: 0, medias: 0 })
    expect(await lignesDemo()).toEqual(premiere)
  })

  it('should empty exactly what it created (rows and files) and leave every other row alone', async () => {
    const intrus = await creerVitrineExplorable({ username: 'demo-vrai-compte' })
    // Même préfixe d'identifiant, mais pas l'adresse réservée : jamais supprimé.
    const faux = await createUser({ id: `${PREFIXE_ID_DEMO}intrus`, email: 'intrus@example.test' })
    await creerDemo()
    expect(await fichiersSous(mediasDir())).toSatisfy((f: string[]) => f.some((chemin) => chemin.includes(`${PREFIXE_ID_DEMO}yannick`)))

    const supprime = await viderDemo()
    expect(supprime).toEqual({ utilisateurs: 15, vitrines: 15, services: NB_SERVICES, realisations: NB_REALISATIONS, medias: NB_MEDIAS })
    // Restent : le faux compte (même préfixe d'identifiant) et la vitrine d'un vrai compte nommée « demo-… ».
    expect(await lignesDemo()).toEqual({ utilisateurs: 1, vitrines: 1, services: 0, realisations: 0, medias: 0 })
    expect((await fichiersSous(mediasDir())).filter((chemin) => chemin.includes(`${PREFIXE_ID_DEMO}yannick`))).toEqual([])
    expect(await db.$count(vitrines, eq(vitrines.id, intrus.id))).toBe(1)
    expect(await db.$count(users, eq(users.id, faux.id))).toBe(1)
    expect(await viderDemo()).toEqual({ utilisateurs: 0, vitrines: 0, services: 0, realisations: 0, medias: 0 })
  })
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
