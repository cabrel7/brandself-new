// Explorer : rotation équitable du jour. Elle ne départage que des éléments égaux par ailleurs ; aucun classement payant ni critère de plan.
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'

/** Jour de la rotation (UTC) : deux appels le même jour rendent le même ordre, qui change le lendemain. */
export function jourRotation(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export function sqlRotation(id: AnyPgColumn, now: Date): SQL {
  return sql`md5(${id} || ${jourRotation(now)}::text)`
}
