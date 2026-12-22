import { describe, expect, it } from 'vitest'
import { loadEnv } from '../../shared/env'

// Explorer v1 : EXPLORER_PUBLIC est un frein d'urgence, ouvert par défaut.

const BASE = {
  DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
  REDIS_URL: 'redis://localhost:6379',
  NUXT_BETTER_AUTH_SECRET: 'secret-de-test-au-moins-trente-deux-caracteres',
}

describe('EXPLORER_PUBLIC', () => {
  it('Given la variable absente Then Explorer est ouvert', () => {
    expect(loadEnv(BASE).EXPLORER_PUBLIC).toBe(true)
  })
  it('Given la variable vide Then Explorer est ouvert', () => {
    expect(loadEnv({ ...BASE, EXPLORER_PUBLIC: '' }).EXPLORER_PUBLIC).toBe(true)
  })
  it('Given la variable à false Then Explorer est fermé', () => {
    expect(loadEnv({ ...BASE, EXPLORER_PUBLIC: 'false' }).EXPLORER_PUBLIC).toBe(false)
  })
  it('Given une valeur invalide Then la configuration est refusée', () => {
    expect(() => loadEnv({ ...BASE, EXPLORER_PUBLIC: 'peut-etre' })).toThrow()
  })
})
