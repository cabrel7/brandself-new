import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { H3Event } from 'h3'
import { ipALimiter } from '../../server/utils/explorer-entrees'

// Le rendu serveur d'une page Explorer appelle l'API par `$fetch` interne (Nitro → `node-mock-http`). Si ces appels étaient
// limités, toutes les pages rendues côté serveur partageraient UNE clé et le robot de Google suffirait à bloquer tout le monde
// (429). Le socket simulé de `node-mock-http` a `remoteAddress === ''` : c'est cette prémisse que ce fichier garde.

function evenement(remoteAddress: string | undefined, entetes: Record<string, string> = {}): H3Event {
  return { node: { req: { socket: { remoteAddress }, headers: entetes } } } as unknown as H3Event
}

describe('ipALimiter', () => {
  it('Given un appel interne de Nitro (remoteAddress vide) Then il n\'est jamais limité', () => {
    expect(ipALimiter(evenement(''))).toBeNull()
  })
  it('Given un appel interne avec un X-Forwarded-For forgé Then il n\'est toujours pas limité (inoffensif : interne)', () => {
    expect(ipALimiter(evenement('', { 'x-forwarded-for': '203.0.113.7' }))).toBeNull()
  })
  it('Given un socket détruit (undefined) Then il n\'est pas limité non plus : le client ne reçoit rien', () => {
    expect(ipALimiter(evenement(undefined))).toBeNull()
  })
  it('Given une connexion externe (adresse réelle) Then son adresse sert de clé', () => {
    expect(ipALimiter(evenement('203.0.113.9'))).toBe('203.0.113.9')
  })
  it('Given nginx (boucle locale) et un X-Forwarded-For valide Then la clé est l\'adresse du visiteur, pas celle de nginx', () => {
    expect(ipALimiter(evenement('127.0.0.1', { 'x-forwarded-for': '203.0.113.9' }))).toBe('203.0.113.9')
  })
  it('Given une adresse non IP Then la clé reste distincte de celle d\'un appel interne (jamais exempté)', () => {
    expect(ipALimiter(evenement('pas-une-ip'))).toBe('inconnue')
  })
})

describe('prémisse : le socket simulé de Nitro', () => {
  it('should have remoteAddress "" in node-mock-http (the module Nitro uses for its internal $fetch)', () => {
    const magasin = resolve(__dirname, '../../node_modules/.pnpm')
    const dossier = readdirSync(magasin).find((nom) => nom.startsWith('node-mock-http@'))
    expect(dossier, 'node-mock-http introuvable dans node_modules/.pnpm').toBeDefined()
    const fichier = join(magasin, dossier as string, 'node_modules/node-mock-http/dist/index.mjs')
    expect(existsSync(fichier)).toBe(true)
    const source = readFileSync(fichier, 'utf8')
    expect(source).toMatch(/remoteAddress=""/)
    expect(source).not.toMatch(/remoteAddress=void 0/)
  })
})
