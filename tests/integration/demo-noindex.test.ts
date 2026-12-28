// Vitrines de démonstration (préfixe `demo-`) en ligne pour la recette : hors du sitemap des vitrines, Explorer sans indexation tant qu'une
// vitrine de démonstration existe, nom `demo-…` interdit à un vrai utilisateur. PG et Redis réels ; le middleware tourne sur un vrai serveur h3.
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { randomUUID } from 'node:crypto'
import { createApp, defineEventHandler, toNodeListener } from 'h3'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { db } from '../../server/utils/db'
import { services, vitrines } from '../../shared/db/schema'
import type { SitemapUrlDTO } from '../../shared/dto/media'
import { PREFIXE_USERNAME_DEMO as PREFIXE_DU_SEED } from '../../server/db/seed-explorer-demo'
import { CONTEXTE_EXPLORER_DEMO, PREFIXE_USERNAME_DEMO } from '../../shared/demo'
import middleware from '../../server/middleware/explorer-demo-noindex'
import { explorerContientDemo, reinitialiserCacheDemo } from '../../server/services/explorer/demo'
import { listerUrlsSitemap } from '../../server/services/seo-sitemap'
import { verifierNomUtilisateur } from '../../server/services/configuration/catalogues'
import { checkUsernameAvailability } from '../../server/services/vitrines'
import { createUser } from './support/fabriques'
import { appelerExplorer, creerVitrineExplorable, viderCompteurs } from './explorer-api-support'

const SEUIL = 3

async function sitemapExplorer(): Promise<string[]> {
  await viderCompteurs()
  return ((await appelerExplorer('sitemap')).corps as { urls: SitemapUrlDTO[] }).urls.map((u) => u.loc)
}

/** Assez de vraies vitrines pour que la page d'accueil et le domaine « Cardiologue » soient annoncés dans le sitemap d'Explorer. */
async function creerVraiesVitrines(): Promise<void> {
  for (let i = 0; i < SEUIL; i++) await creerVitrineExplorable()
}

beforeEach(() => reinitialiserCacheDemo())
afterEach(() => reinitialiserCacheDemo())

describe('Préfixe des vitrines de démonstration', () => {
  it('should be the prefix the seed writes on every demo username', () => {
    expect(PREFIXE_DU_SEED).toBe(PREFIXE_USERNAME_DEMO)
  })
})

describe('Sitemap des vitrines', () => {
  it('should list a real vitrine with its services and never a demo vitrine', async () => {
    const reelle = await creerVitrineExplorable({ username: 'cabrel-levis' })
    const demo = await creerVitrineExplorable({ username: `${PREFIXE_USERNAME_DEMO}awa-ndour` })
    const [serviceReel] = await db.select({ slug: services.slug }).from(services).where(eq(services.vitrineId, reelle.id))
    const [serviceDemo] = await db.select({ slug: services.slug }).from(services).where(eq(services.vitrineId, demo.id))

    const urls = (await listerUrlsSitemap(new Date())).map((u) => u.loc)

    expect(urls).toContain('/cabrel-levis')
    expect(urls).toContain(`/cabrel-levis/services/${serviceReel?.slug}`)
    expect(urls.filter((loc) => loc.includes(PREFIXE_USERNAME_DEMO))).toEqual([])
    expect(urls).not.toContain(`/${demo.username}/services/${serviceDemo?.slug}`)
  })

  it('should keep a real username that only contains the prefix in the middle', async () => {
    await creerVitrineExplorable({ username: 'ma-demo-photo' })
    expect((await listerUrlsSitemap(new Date())).map((u) => u.loc)).toContain('/ma-demo-photo')
  })
})

describe('Sitemap d’Explorer', () => {
  it('should announce the pages that reach the threshold when there is no demo vitrine', async () => {
    await creerVraiesVitrines()
    const urls = await sitemapExplorer()
    expect(urls).toContain('/explorer')
    expect(urls.length).toBeGreaterThan(1)
  })

  it('should be empty as soon as one demo vitrine exists, whatever the number of real vitrines', async () => {
    await creerVraiesVitrines()
    await creerVitrineExplorable({ username: `${PREFIXE_USERNAME_DEMO}awa-ndour` })
    expect(await sitemapExplorer()).toEqual([])
  })

  it('should announce the pages again once the last demo vitrine is removed, with no code change', async () => {
    await creerVraiesVitrines()
    const demo = await creerVitrineExplorable({ username: `${PREFIXE_USERNAME_DEMO}awa-ndour` })
    expect(await sitemapExplorer()).toEqual([])

    await db.delete(vitrines).where(eq(vitrines.id, demo.id))
    reinitialiserCacheDemo()
    expect(await sitemapExplorer()).toContain('/explorer')
  })
})

describe('Détection d’une vitrine de démonstration', () => {
  it('should be false with real vitrines only, even published and explorable', async () => {
    await creerVitrineExplorable({ username: 'cabrel-levis' })
    expect(await explorerContientDemo()).toBe(false)
  })

  it('should be true when a demo vitrine exists, published or not', async () => {
    await creerVitrineExplorable({ username: `${PREFIXE_USERNAME_DEMO}brouillon`, publiee: false })
    expect(await explorerContientDemo()).toBe(true)
  })

  it('should keep its answer for a short time, then read the base again', async () => {
    expect(await explorerContientDemo()).toBe(false)
    await creerVitrineExplorable({ username: `${PREFIXE_USERNAME_DEMO}awa-ndour` })
    expect(await explorerContientDemo()).toBe(false)
    reinitialiserCacheDemo()
    expect(await explorerContientDemo()).toBe(true)
  })
})

describe('Nom d’utilisateur', () => {
  it('should refuse a name that starts with the demo prefix, so a real professional is never hidden from search engines', async () => {
    await expect(verifierNomUtilisateur(`${PREFIXE_USERNAME_DEMO}studio`)).rejects.toMatchObject({ code: 'NOM_BLOQUE' })
    await expect(verifierNomUtilisateur('DEMO-Studio')).rejects.toMatchObject({ code: 'NOM_BLOQUE' })
  })

  it('should still accept a name that merely resembles the prefix', async () => {
    await expect(verifierNomUtilisateur('demonstration-photo')).resolves.toBeUndefined()
    await expect(verifierNomUtilisateur('studio-demo')).resolves.toBeUndefined()
  })

  it('should answer « reserve » to the live availability check', async () => {
    const user = await createUser()
    const resultat = await checkUsernameAvailability(user.id, `${PREFIXE_USERNAME_DEMO}${randomUUID().slice(0, 6)}`)
    expect(resultat).toMatchObject({ disponible: false, raison: 'reserve' })
  })
})

// Le middleware ne pose pas d'en-tête (le module robots l'écrase en production) : il marque la requête, et la page en tire sa directive.
// Le « rendu » de ce serveur de test renvoie le marqueur tel que la page le lirait.
describe('Marqueur des pages d’Explorer', () => {
  let serveur: Server
  let origine: string
  beforeAll(async () => {
    const app = createApp().use(middleware).use(defineEventHandler((event) => String(event.context[CONTEXTE_EXPLORER_DEMO] === true)))
    serveur = createServer(toNodeListener(app))
    await new Promise<void>((pret) => serveur.listen(0, '127.0.0.1', pret))
    origine = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`
  })
  afterAll(async () => {
    await new Promise((fini) => serveur.close(fini))
  })

  const marque = async (chemin: string): Promise<boolean> => (await (await fetch(`${origine}${chemin}`)).text()) === 'true'

  it('should not mark any request while no demo vitrine exists', async () => {
    await creerVitrineExplorable({ username: 'cabrel-levis' })
    expect(await marque('/explorer')).toBe(false)
    expect(await marque('/explorer/professionnels')).toBe(false)
  })

  it('should mark every Explorer page while a demo vitrine exists', async () => {
    await creerVitrineExplorable({ username: `${PREFIXE_USERNAME_DEMO}awa-ndour` })
    for (const chemin of ['/explorer', '/explorer/', '/explorer/professionnels', '/explorer/services?vue=tout', '/explorer/categories/cardiologue', '/explorer/lieux/cm/douala', '/explorer/realisations', '/EXPLORER/services', '/%65xplorer/services']) {
      expect(await marque(chemin), chemin).toBe(true)
    }
  })

  it('should leave the rest of the site and the JSON API unmarked', async () => {
    await creerVitrineExplorable({ username: `${PREFIXE_USERNAME_DEMO}awa-ndour` })
    for (const chemin of ['/', '/tarifs', '/cabrel-levis', '/explorerateur', '/api/explorer/accueil']) {
      expect(await marque(chemin), chemin).toBe(false)
    }
  })

  it('should stop marking requests after the last demo vitrine is removed', async () => {
    const demo = await creerVitrineExplorable({ username: `${PREFIXE_USERNAME_DEMO}awa-ndour` })
    expect(await marque('/explorer')).toBe(true)
    await db.delete(vitrines).where(eq(vitrines.id, demo.id))
    reinitialiserCacheDemo()
    expect(await marque('/explorer')).toBe(false)
  })
})
