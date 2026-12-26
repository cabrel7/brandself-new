// Explorer : réalisations publiques (page Réalisations et pages de ville, de pays, de catégorie). Actives, avec image, de vitrines visibles seulement.
// Ordre : tour de rôle. Une réalisation par vitrine à chaque tour, les vitrines et leurs réalisations suivant la rotation du jour ; jamais alphabétique.
import { and, asc, eq, getTableColumns, isNotNull, lte, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { PageRealisationsExplorerDTO, RealisationExplorerDTO } from '../../../shared/dto/explorer'
import { EXPLORER_PAR_PAGE, pagesExplorer } from '../../../shared/explorer'
import type { RealisationsExplorerQuery } from '../../../shared/schemas/explorer'
import { medias, realisations, vitrines } from '../../../shared/db/schema'
import { NotFoundError } from '../../exceptions/http'
import { toRealisationExplorerResource } from '../../resources/explorer'
import { db } from '../../utils/db'
import { colonnesVitrineLiee } from './colonnes'
import { lireFacettes } from './facettes'
import { sqlArbreDomaines, sqlFiltreDomaine, sqlFiltreLieu } from './filtres'
import { sqlRotation } from './rotation'
import { sqlVitrineExplorable } from './visibilite'

function sqlMontrable(now: Date): SQL | undefined {
  return and(eq(realisations.actif, true), isNotNull(realisations.imageMediaId), sqlVitrineExplorable(now))
}

interface Tranche { limite: number, decalage?: number, parVitrine?: number }

/** Réalisations montrables des vitrines qui vérifient `filtre` (une condition sur `vitrines`). */
export async function lireRealisations(filtre: SQL | undefined, now: Date, { limite, decalage = 0, parVitrine }: Tranche): Promise<RealisationExplorerDTO[]> {
  const classees = db
    .select({ id: realisations.id, tour: sql<number>`row_number() OVER (PARTITION BY ${realisations.vitrineId} ORDER BY ${sqlRotation(realisations.id, now)}, ${realisations.id})`.as('tour') })
    .from(realisations)
    .innerJoin(vitrines, eq(vitrines.id, realisations.vitrineId))
    .where(and(sqlMontrable(now), filtre))
    .as('realisations_classees')
  const mediaPortrait = alias(medias, 'media_portrait')
  const lignes = await db
    .select({
      slug: realisations.slug,
      titre: realisations.titre,
      image: getTableColumns(medias),
      vitrine: colonnesVitrineLiee,
      portrait: getTableColumns(mediaPortrait),
      domaineSlug: sql<string | null>`domaine_auteur.slug`,
      domaineLibelle: sql<string | null>`domaine_auteur.libelle`,
    })
    .from(realisations)
    .innerJoin(classees, eq(classees.id, realisations.id))
    .innerJoin(vitrines, eq(vitrines.id, realisations.vitrineId))
    .innerJoin(medias, eq(medias.id, realisations.imageMediaId))
    .innerJoin(mediaPortrait, eq(mediaPortrait.id, vitrines.photoMediaId))
    .leftJoin(sql`(${sqlArbreDomaines}) AS domaine_auteur`, sql`domaine_auteur.categorie_id = ${vitrines.explorerMetierId}`)
    .where(parVitrine === undefined ? undefined : lte(classees.tour, parVitrine))
    .orderBy(asc(classees.tour), sqlRotation(vitrines.id, now), asc(vitrines.id))
    .limit(limite)
    .offset(decalage)
  return lignes.map(toRealisationExplorerResource)
}

/** Page Réalisations : filtres cumulables, facettes, 404 au-delà de la dernière page. */
export async function listerRealisations(requete: RealisationsExplorerQuery, now: Date): Promise<PageRealisationsExplorerDTO> {
  const filtre = and(sqlFiltreDomaine(requete.domaine), sqlFiltreLieu(requete))
  const [[comptage], cartes, facettes] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(realisations).innerJoin(vitrines, eq(vitrines.id, realisations.vitrineId)).where(and(sqlMontrable(now), filtre)),
    lireRealisations(filtre, now, { limite: EXPLORER_PAR_PAGE, decalage: (requete.page - 1) * EXPLORER_PAR_PAGE }),
    lireFacettes('realisations', sqlMontrable(now), requete),
  ])
  const total = comptage?.total ?? 0
  const pages = pagesExplorer(total)
  if (requete.page > pages) throw new NotFoundError('REALISATION_INTROUVABLE')
  return { realisations: cartes, total, page: requete.page, pages, facettes }
}
