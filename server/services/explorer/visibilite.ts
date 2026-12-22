// Explorer v1 : UNIQUE définition SQL de « visible dans Explorer ». Toute liste, recherche, compteur et sitemap d'Explorer passe par
// `sqlVitrineExplorable` : aucune autre ne relit ces critères. Jumeau SQL de `evaluerExplorable` (shared/explorer.ts), prouvé équivalent
// par tests/integration/explorer-visibilite-equivalence.test.ts. Les critères propres à l'état (ouverture, exclusion) s'y ajoutent.
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { vitrines } from '../../../shared/db/schema'
import { sqlVitrinePublique } from '../visibilite'

/**
 * Vitrine publique (`sqlVitrinePublique`), ouverte et non exclue, avec photo, nom, métier de niveau 3 actif sous des ancêtres actifs, ville
 * dans un pays ouvert, accroche et au moins un service actif. `now` est l'instant de référence (apparition à `explorer_ouvert_le`).
 * Les sous-requêtes sont corrélées à `v` : le prédicat s'applique tel quel à une liste, une jointure ou un GROUP BY.
 */
export function sqlVitrineExplorable(now: Date, v: typeof vitrines = vitrines): SQL {
  return sql`(${sqlVitrinePublique(v)}
    AND ${v.explorerOuvertLe} IS NOT NULL AND ${v.explorerOuvertLe} <= ${now}
    AND ${v.explorerExcluLe} IS NULL
    AND ${v.photoMediaId} IS NOT NULL
    AND btrim(${v.prenom} || ${v.nom}) <> ''
    AND EXISTS (
      SELECT 1 FROM explorer_categories exm
        JOIN explorer_categories exc ON exc.id = exm.parent_id
        JOIN explorer_categories exd ON exd.id = exc.parent_id
      WHERE exm.id = ${v.explorerMetierId} AND exm.niveau = 3 AND exm.actif AND exc.actif AND exd.actif)
    AND EXISTS (SELECT 1 FROM pays exp WHERE exp.code = upper(btrim(${v.pays})) AND exp.explorer_ouvert)
    AND btrim(coalesce(${v.ville}, '')) <> ''
    AND btrim(coalesce(${v.accroche}, '')) <> ''
    AND EXISTS (SELECT 1 FROM services exs WHERE exs.vitrine_id = ${v.id} AND exs.actif))`
}
