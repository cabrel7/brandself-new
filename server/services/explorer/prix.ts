// Explorer : prix comparables. Les montants sont en unité mineure de LEUR devise (francs tels quels, euros et dollars en centimes) : jamais comparés entre devises.
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { services } from '../../../shared/db/schema'
import { EXPLORER_DEVISES_BUDGET } from '../../../shared/explorer'

/** Service payant dont le prix est comparable (XAF ou XOF, en francs) : seul à entrer dans une tranche de budget. */
export function sqlPrixEnFrancs(): SQL {
  const devises = sql.join(EXPLORER_DEVISES_BUDGET.map((d) => sql`${d}`), sql`, `)
  return sql`(${services.tarif} = 'payant' AND ${services.prixMontant} IS NOT NULL AND ${services.prixDevise} IN (${devises}))`
}
