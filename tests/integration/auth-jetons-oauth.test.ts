import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { eq, sql } from 'drizzle-orm'
import { betterAuth } from 'better-auth'
import { describe, expect, it } from 'vitest'
import { accounts } from '../../shared/db/schema'
import { CHAMPS_JETONS_OAUTH, jetonsOauthEffaces } from '../../shared/auth-jetons'
import { db } from '../../server/utils/db'
import { createUser } from './support/fabriques'

// Minimisation : les jetons OAuth de Google ne sont JAMAIS stockés. Better Auth est construit avec les MÊMES options que
// l'application (`optionsAuth`) sur la base PostgreSQL réelle ; les écritures passent par son `internalAdapter`
// (createAccount = création du compte lié, updateAccount = mise à jour à chaque reconnexion), donc par les vrais hooks.
// Le flux OAuth complet exigerait un faux Google : la couche prouvée ici est la base, pas le fournisseur.

const SECRET = process.env.NUXT_BETTER_AUTH_SECRET ?? ''
const MIGRATION = path.resolve(import.meta.dirname, '../../server/db/migrations/0038_s17_purge_jetons_google.sql')
const FOURNISSEUR = 'google'
const DANS_UNE_HEURE = new Date(Date.now() + 3_600_000)
const DANS_UN_MOIS = new Date(Date.now() + 30 * 86_400_000)

async function contexteAuth(sansHooksCompte = false) {
  const { optionsAuth } = await import('../../server/auth.config')
  const { account: _hooksCompte, ...hooksSansCompte } = optionsAuth.databaseHooks ?? {}
  const hooks = sansHooksCompte ? hooksSansCompte : optionsAuth.databaseHooks
  const auth = betterAuth({
    ...optionsAuth,
    databaseHooks: hooks,
    secret: SECRET,
    baseURL: 'http://localhost:3000',
    basePath: '/api/auth',
  })
  return (await auth.$context).internalAdapter
}

function jetonsGoogle() {
  return {
    accessToken: 'ya29.secret-acces',
    refreshToken: '1//secret-renouvellement',
    idToken: 'eyJ.secret.identite',
    accessTokenExpiresAt: DANS_UNE_HEURE,
    refreshTokenExpiresAt: DANS_UN_MOIS,
  }
}

async function lire(id: string) {
  const [ligne] = await db.select().from(accounts).where(eq(accounts.id, id))
  return ligne!
}

function jetonsDe(ligne: typeof accounts.$inferSelect) {
  return Object.fromEntries(CHAMPS_JETONS_OAUTH.map((champ) => [champ, ligne[champ]]))
}

const TOUS_NULS = Object.fromEntries(CHAMPS_JETONS_OAUTH.map((champ) => [champ, null]))

describe('jetons OAuth Google jamais stockés', () => {
  it('should force every token field to null (pure function)', () => {
    expect(jetonsOauthEffaces()).toEqual(TOUS_NULS)
    expect(Object.keys(jetonsOauthEffaces()).sort()).toEqual([...CHAMPS_JETONS_OAUTH].sort())
  })

  it('should keep tokens when the hooks are absent (control: the test discriminates)', async () => {
    const adapter = await contexteAuth(true)
    const user = await createUser()
    const cree = await adapter.createAccount({ userId: user.id, providerId: FOURNISSEUR, accountId: randomUUID(), ...jetonsGoogle() })
    expect((await lire(cree.id)).accessToken).toBe('ya29.secret-acces')
  })

  it('should create the linked account without any token', async () => {
    const adapter = await contexteAuth()
    const user = await createUser()
    const accountId = randomUUID()
    const cree = await adapter.createAccount({ userId: user.id, providerId: FOURNISSEUR, accountId, scope: 'openid,email,profile', ...jetonsGoogle() })
    const ligne = await lire(cree.id)
    expect(ligne).toMatchObject({ providerId: FOURNISSEUR, accountId, userId: user.id, scope: 'openid,email,profile' })
    expect(jetonsDe(ligne)).toEqual(TOUS_NULS)
  })

  it('should link an account (linkAccount path) without any token', async () => {
    const adapter = await contexteAuth()
    const user = await createUser()
    const lie = await adapter.linkAccount({ userId: user.id, providerId: FOURNISSEUR, accountId: randomUUID(), ...jetonsGoogle() })
    expect(jetonsDe(await lire(lie.id))).toEqual(TOUS_NULS)
  })

  it('should keep tokens null on sign-in update while the account stays linked', async () => {
    const adapter = await contexteAuth()
    const user = await createUser()
    const accountId = randomUUID()
    const cree = await adapter.createAccount({ userId: user.id, providerId: FOURNISSEUR, accountId })
    await adapter.updateAccount(cree.id, { providerId: FOURNISSEUR, ...jetonsGoogle() })
    const ligne = await lire(cree.id)
    expect(ligne).toMatchObject({ providerId: FOURNISSEUR, accountId, userId: user.id })
    expect(jetonsDe(ligne)).toEqual(TOUS_NULS)
  })

  it('should erase tokens already stored for google only, keeping the link (migration 0038, idempotent)', async () => {
    const adapter = await contexteAuth(true)
    const user = await createUser()
    const google = await adapter.createAccount({ userId: user.id, providerId: FOURNISSEUR, accountId: randomUUID(), scope: 'openid', ...jetonsGoogle() })
    const autre = await adapter.createAccount({ userId: user.id, providerId: 'autre', accountId: randomUUID(), ...jetonsGoogle() })
    const requete = readFileSync(MIGRATION, 'utf8')
    await db.execute(sql.raw(requete))
    await db.execute(sql.raw(requete))
    const apres = await lire(google.id)
    expect(apres).toMatchObject({ providerId: FOURNISSEUR, userId: user.id, scope: 'openid' })
    expect(jetonsDe(apres)).toEqual(TOUS_NULS)
    expect((await lire(autre.id)).accessToken).toBe('ya29.secret-acces')
  })
})
