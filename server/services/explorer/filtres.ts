// Explorer : filtres communs aux listes (domaine, pays, ville). Un slug inconnu ne correspond à personne (liste vide), jamais une erreur.
// Valeurs toujours en paramètres liés.
import { and, inArray, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { vitrines } from '../../../shared/db/schema'

export interface LieuFiltre { pays?: string, ville?: string }
export interface FiltresListe extends LieuFiltre { domaine?: string }

export function sqlDansPays(code: string): SQL {
  return sql`upper(btrim(${vitrines.pays})) = ${code.toUpperCase()}`
}

/** Domaine (niveau 1) de chaque catégorie active, elle-même comprise : même arbre pour filtrer, compter et nommer le domaine d'une vitrine. */
export const sqlArbreDomaines = sql`
  WITH RECURSIVE arbre AS (
    SELECT id, slug, libelle, ordre FROM explorer_categories WHERE niveau = 1 AND actif
    UNION ALL
    SELECT c.id, a.slug, a.libelle, a.ordre FROM explorer_categories c JOIN arbre a ON c.parent_id = a.id WHERE c.actif
  ) SELECT id AS categorie_id, slug, libelle, ordre FROM arbre`

export function sqlFiltreDomaine(slug: string | undefined): SQL | undefined {
  return slug === undefined ? undefined : sql`${vitrines.explorerMetierId} IN (SELECT categorie_id FROM (${sqlArbreDomaines}) AS arbre_filtre WHERE slug = ${slug})`
}

/** Pays et ville. La ville est celle RECONNUE par Explorer, dans le pays de la vitrine (comme la page de ville et les compteurs). */
export function sqlFiltreLieu({ pays, ville }: LieuFiltre): SQL | undefined {
  return and(
    pays === undefined ? undefined : sqlDansPays(pays),
    ville === undefined
      ? undefined
      : sql`${vitrines.explorerVilleId} IN (SELECT v.id FROM explorer_villes v WHERE v.slug = ${ville} AND v.actif AND v.pays_code = upper(btrim(${vitrines.pays})))`,
  )
}

/** Clé de tri : 1 pour une vitrine déjà montrée plus haut sur la page, 0 sinon (les autres passent d'abord). */
export function sqlDejaMontree(usernames: ReadonlySet<string>): SQL {
  return usernames.size === 0 ? sql`0::int` : sql`(${inArray(vitrines.username, [...usernames])})::int`
}
