import { sql } from 'drizzle-orm'
import { db } from '../utils/db'
import { redis } from '../utils/redis'

export interface EtatSante {
  statut: 'ok' | 'degrade'
  base: boolean
  redis: boolean
}

/** Ce que la route publique renvoie : le statut seul, ni la version ni l'état détaillé des services internes. */
export interface ReponsePubliqueSante {
  statut: EtatSante['statut']
}

async function verifierBase(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`)
    return true
  } catch {
    return false
  }
}

async function verifierRedis(): Promise<boolean> {
  try {
    const reponse = await redis.ping()
    return reponse === 'PONG'
  } catch {
    return false
  }
}

const HTTP_OK = 200
const HTTP_INDISPONIBLE = 503

export function codeHttpSante(etat: EtatSante): number {
  return etat.statut === 'ok' ? HTTP_OK : HTTP_INDISPONIBLE
}

export function reponsePubliqueSante(etat: EtatSante): ReponsePubliqueSante {
  return { statut: etat.statut }
}

export async function verifierSante(): Promise<EtatSante> {
  const [base, redisOk] = await Promise.all([verifierBase(), verifierRedis()])
  return {
    statut: base && redisOk ? 'ok' : 'degrade',
    base,
    redis: redisOk,
  }
}
