// Explorer v5 : « À la une » et ses voisines. Rotation déterministe par jour (UTC, comme le reste d'Explorer) : deux appels le même jour rendent la même
// vitrine, qui change le lendemain. AUCUN classement payant ni critère de plan. « À la une » = une vitrine visible avec photo ET au moins une réalisation
// active avec image ; les voisines = deux autres vitrines visibles (celles qui ont une réalisation d'abord). Moins de 3 vitrines au total : pas de voisines.
import { and, asc, eq, ne, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { EXPLORER_VOISINES } from '../../../shared/explorer-besoins'
import type { FicheProfessionnelExplorerDTO } from '../../../shared/dto/explorer'
import { medias, vitrines } from '../../../shared/db/schema'
import { db } from '../../utils/db'
import { colonnesFiche } from './colonnes'
import { chargerFiches } from './fiches'
import { sqlDejaMontree } from './filtres'
import { sqlVitrineExplorable } from './visibilite'

/** Graine propre aux voisines : leur ordre ne suit pas celui de « À la une ». */
const GRAINE_VOISINES = 'voisines'

export interface ALaUneExplorer {
  aLaUne: FicheProfessionnelExplorerDTO | null
  voisines: FicheProfessionnelExplorerDTO[]
}

function sqlAUneRealisation(): SQL {
  return sql`EXISTS (SELECT 1 FROM realisations exr WHERE exr.vitrine_id = ${vitrines.id} AND exr.actif AND exr.image_media_id IS NOT NULL)`
}

/** `dejaMontrees` : usernames montrés plus haut sur la page ; ils ne reviennent ici que s'il n'y a personne d'autre. */
export async function lireALaUne(now: Date, jour: string, dejaMontrees: ReadonlySet<string> = new Set()): Promise<ALaUneExplorer> {
  const deja = sqlDejaMontree(dejaMontrees)
  const [une] = await db
    .select(colonnesFiche)
    .from(vitrines)
    .innerJoin(medias, eq(medias.id, vitrines.photoMediaId))
    .where(and(sqlVitrineExplorable(now), sqlAUneRealisation()))
    .orderBy(deja, sql`md5(${vitrines.id} || ${jour})`, asc(vitrines.id))
    .limit(1)
  if (!une) return { aLaUne: null, voisines: [] }
  const autres = await db
    .select(colonnesFiche)
    .from(vitrines)
    .innerJoin(medias, eq(medias.id, vitrines.photoMediaId))
    .where(and(sqlVitrineExplorable(now), ne(vitrines.id, une.id)))
    .orderBy(deja, sql`(${sqlAUneRealisation()}) DESC`, sql`md5(${vitrines.id} || ${jour} || ${GRAINE_VOISINES})`, asc(vitrines.id))
    .limit(EXPLORER_VOISINES)
  // Une seule autre vitrine (ou aucune) : moins de 3 au total, le trio serait incomplet.
  const [fiche, ...voisines] = await chargerFiches([une, ...(autres.length === EXPLORER_VOISINES ? autres : [])])
  return { aLaUne: fiche ?? null, voisines }
}
