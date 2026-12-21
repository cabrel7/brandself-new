// Test HTTP réel (serveur Node + h3 1.15, la pile de Nitro 2) du X-Robots-Tag des erreurs. Reproduit le chemin de production :
// un middleware pose « index » tôt (comme @nuxtjs/robots), puis `onError` rend la page d'erreur et l'envoie lui-même (comme
// le gestionnaire d'erreurs de Nuxt) : h3 sort alors AVANT `onBeforeResponse`, donc un hook `beforeResponse` n'est jamais appelé.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createApp, createError, eventHandler, send, setResponseHeader, setResponseStatus, toNodeListener } from 'h3'

type Rappel = (event: never) => unknown
const crochets = new Map<string, Rappel[]>()
vi.stubGlobal('defineNitroPlugin', (plugin: (app: unknown) => void) => {
  plugin({ hooks: { hook: (nom: string, fn: Rappel) => crochets.set(nom, [...(crochets.get(nom) ?? []), fn]) } })
})
await import('../../server/plugins/robots-erreurs')

const INDEX = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
let serveur: Server
let base = ''

beforeAll(async () => {
  const app = createApp({
    onRequest: async (event) => {
      for (const fn of crochets.get('request') ?? []) await fn(event as never)
    },
    onError: async (error, event) => {
      setResponseStatus(event, error.statusCode)
      setResponseHeader(event, 'content-type', 'text/html;charset=UTF-8')
      await send(event, '<html><head><meta name="robots" content="noindex"></head></html>')
    },
    onBeforeResponse: async (event) => {
      for (const fn of crochets.get('beforeResponse') ?? []) await fn(event as never)
    },
  })
  app.use(eventHandler((event) => { setResponseHeader(event, 'X-Robots-Tag', INDEX) }))
  app.use('/vitrine-absente', eventHandler(() => { throw createError({ statusCode: 404 }) }))
  app.use('/panne', eventHandler(() => { throw createError({ statusCode: 500 }) }))
  app.use('/', eventHandler((event) => {
    if (event.path !== '/') throw createError({ statusCode: 404 })
    return '<html>accueil</html>'
  }))
  serveur = createServer(toNodeListener(app))
  await new Promise<void>((resolve) => serveur.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`
})

afterAll(async () => {
  await new Promise<void>((resolve) => serveur.close(() => resolve()))
})

describe('X-Robots-Tag des réponses d\'erreur (HTTP réel)', () => {
  it('should answer noindex, never index, on a 404 for an unknown address', async () => {
    const reponse = await fetch(`${base}/adresse/inexistante`)
    expect(reponse.status).toBe(404)
    expect(reponse.headers.get('x-robots-tag')).toBe('noindex')
  })

  it('should answer noindex on a 404 for a missing vitrine', async () => {
    const reponse = await fetch(`${base}/vitrine-absente`)
    expect(reponse.status).toBe(404)
    expect(reponse.headers.get('x-robots-tag')).toBe('noindex')
  })

  it('should answer noindex on a 500', async () => {
    const reponse = await fetch(`${base}/panne`)
    expect(reponse.status).toBe(500)
    expect(reponse.headers.get('x-robots-tag')).toBe('noindex')
  })

  it('should keep the indexable header of a 200 page untouched', async () => {
    const reponse = await fetch(`${base}/`)
    expect(reponse.status).toBe(200)
    expect(reponse.headers.get('x-robots-tag')).toBe(INDEX)
  })
})
