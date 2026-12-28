// Explorer : facettes d'une liste = nombre d'éléments par domaine et par lieu. Chaque facette tient compte des AUTRES filtres, jamais du sien : le nombre
// affiché à côté d'un choix est celui qu'on obtient en le prenant. Listes complètes (0 compris), dans l'ordre de l'accueil.
import { and, eq, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { ElementFilDTO, EnfantExplorerDTO, FacettesExplorerDTO, LieuExplorerDTO } from '../../../shared/dto/explorer'
import { explorerCategories, explorerVilles, pays, realisations, services, vitrines } from '../../../shared/db/schema'
import { db } from '../../utils/db'
import { sqlArbreDomaines, sqlFiltreDomaine, sqlFiltreLieu } from './filtres'
import type { FiltresListe } from './filtres'

const NIVEAU_DOMAINE = 1

/** Ce qui est compté : des vitrines, ou leurs services ou réalisations. */
export type SourceFacettes = 'vitrines' | 'services' | 'realisations'
const SOURCES: Record<SourceFacettes, SQL> = {
  vitrines: sql`${vitrines}`,
  services: sql`${services} INNER JOIN ${vitrines} ON ${vitrines.id} = ${services.vitrineId}`,
  realisations: sql`${realisations} INNER JOIN ${vitrines} ON ${vitrines.id} = ${realisations.vitrineId}`,
}

type LigneDomaine = { slug: string, nombre: number }
type LigneLieu = { pays: string, ville: string | null, nombre: number }

/** Tous les domaines actifs, dans l'ordre de la taxonomie. */
export async function listerDomaines(): Promise<Array<ElementFilDTO & { id: string }>> {
  return db.select({ id: explorerCategories.id, slug: explorerCategories.slug, libelle: explorerCategories.libelle })
    .from(explorerCategories)
    .where(and(eq(explorerCategories.niveau, NIVEAU_DOMAINE), eq(explorerCategories.actif, true)))
    .orderBy(explorerCategories.ordre, explorerCategories.libelle)
}

/** Tous les pays ouverts puis toutes leurs villes actives (0 compris), les plus fournis d'abord, puis par ordre alphabétique. */
export async function listerLieux(nombrePays: (code: string) => number, nombreVille: (id: string) => number): Promise<LieuExplorerDTO[]> {
  const [paysOuverts, villes] = await Promise.all([
    db.select({ code: pays.code, libelle: pays.libelle }).from(pays).where(eq(pays.explorerOuvert, true)),
    db.select({ id: explorerVilles.id, paysCode: explorerVilles.paysCode, slug: explorerVilles.slug, libelle: explorerVilles.libelle })
      .from(explorerVilles).innerJoin(pays, eq(pays.code, explorerVilles.paysCode)).where(and(eq(explorerVilles.actif, true), eq(pays.explorerOuvert, true))),
  ])
  const parNombre = (a: LieuExplorerDTO, b: LieuExplorerDTO): number => b.nombre - a.nombre || a.libelle.localeCompare(b.libelle, 'fr')
  return [
    ...paysOuverts.map((p): LieuExplorerDTO => ({ pays: p.code, ville: null, slug: p.code.toLowerCase(), libelle: p.libelle, nombre: nombrePays(p.code) })).sort(parNombre),
    ...villes.map((v): LieuExplorerDTO => ({ pays: v.paysCode, ville: v.slug, slug: v.slug, libelle: v.libelle, nombre: nombreVille(v.id) })).sort(parNombre),
  ]
}

/** `base` : visibilité et filtres propres à la liste (tranche, nom…), SANS le domaine ni le lieu. */
export async function lireFacettes(source: SourceFacettes, base: SQL | undefined, filtres: FiltresListe): Promise<FacettesExplorerDTO> {
  const [parDomaine, parLieu, domaines] = await Promise.all([
    db.execute<LigneDomaine>(sql`
      SELECT d.slug, count(*)::int AS nombre
      FROM ${SOURCES[source]} INNER JOIN (${sqlArbreDomaines}) AS d ON d.categorie_id = ${vitrines.explorerMetierId}
      WHERE ${and(base, sqlFiltreLieu(filtres))} GROUP BY d.slug`),
    db.execute<LigneLieu>(sql`
      SELECT upper(btrim(${vitrines.pays})) AS pays, ev.id AS ville, count(*)::int AS nombre
      FROM ${SOURCES[source]} LEFT JOIN explorer_villes ev ON ev.id = ${vitrines.explorerVilleId} AND ev.pays_code = upper(btrim(${vitrines.pays}))
      WHERE ${and(base, sqlFiltreDomaine(filtres.domaine))} GROUP BY 1, 2`),
    listerDomaines(),
  ])
  const nombres = new Map(parDomaine.rows.map((l) => [l.slug, l.nombre]))
  const parCode = new Map<string, number>()
  const villes = new Map<string, number>()
  for (const ligne of parLieu.rows) {
    parCode.set(ligne.pays, (parCode.get(ligne.pays) ?? 0) + ligne.nombre)
    if (ligne.ville !== null) villes.set(ligne.ville, (villes.get(ligne.ville) ?? 0) + ligne.nombre)
  }
  return {
    domaines: domaines.map((d): EnfantExplorerDTO => ({ slug: d.slug, libelle: d.libelle, nombre: nombres.get(d.slug) ?? 0 })),
    lieux: await listerLieux((code) => parCode.get(code) ?? 0, (id) => villes.get(id) ?? 0),
  }
}
