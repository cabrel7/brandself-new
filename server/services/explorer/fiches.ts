// Explorer v5 : fiche d'un professionnel = carte + au plus FICHE_REALISATIONS_MAX réalisations et FICHE_SERVICES_MAX services. Les réalisations et les
// services de TOUTES les vitrines d'une page sont chargés en deux requêtes groupées (fenêtre `row_number()` par vitrine) : jamais une requête par vitrine.
// Seuls les contenus actifs entrent (une réalisation sans image n'est pas montrée). Les appelants ne passent que des vitrines déjà visibles.
import { and, eq, getTableColumns, inArray, isNotNull, lte, sql } from 'drizzle-orm'
import { FICHE_REALISATIONS_MAX, FICHE_SERVICES_MAX } from '../../../shared/dto/explorer'
import type { FicheProfessionnelExplorerDTO } from '../../../shared/dto/explorer'
import { medias, realisations, services } from '../../../shared/db/schema'
import { toFicheProfessionnelResource } from '../../resources/explorer'
import type { LigneCarteExplorer, LigneMiniRealisationExplorer, LigneMiniServiceExplorer } from '../../resources/explorer'
import { db } from '../../utils/db'

/** Ligne d'une carte avec l'identifiant de sa vitrine (`colonnesFiche`). */
export interface LigneFicheExplorer extends LigneCarteExplorer { id: string }

async function realisationsParVitrine(ids: string[]): Promise<Map<string, LigneMiniRealisationExplorer[]>> {
  const rang = sql<number>`row_number() OVER (PARTITION BY ${realisations.vitrineId} ORDER BY ${realisations.enVedette} DESC, ${realisations.ordre} ASC, ${realisations.createdAt} DESC, ${realisations.id} DESC)`
  const classees = db
    .select({ id: realisations.id, rang: rang.as('rang') })
    .from(realisations)
    .where(and(inArray(realisations.vitrineId, ids), eq(realisations.actif, true), isNotNull(realisations.imageMediaId)))
    .as('realisations_classees')
  const lignes = await db
    .select({ vitrineId: realisations.vitrineId, slug: realisations.slug, titre: realisations.titre, image: getTableColumns(medias) })
    .from(realisations)
    .innerJoin(classees, eq(classees.id, realisations.id))
    .innerJoin(medias, eq(medias.id, realisations.imageMediaId))
    .where(lte(classees.rang, FICHE_REALISATIONS_MAX))
    .orderBy(realisations.vitrineId, classees.rang)
  return grouper(lignes, (l) => l.vitrineId)
}

async function servicesParVitrine(ids: string[]): Promise<Map<string, LigneMiniServiceExplorer[]>> {
  const rang = sql<number>`row_number() OVER (PARTITION BY ${services.vitrineId} ORDER BY ${services.enVedette} DESC, ${services.ordre} ASC, ${services.createdAt} DESC, ${services.id} DESC)`
  const classes = db
    .select({ id: services.id, rang: rang.as('rang') })
    .from(services)
    .where(and(inArray(services.vitrineId, ids), eq(services.actif, true)))
    .as('services_classes')
  const lignes = await db
    .select({ vitrineId: services.vitrineId, titre: services.titre, tarif: services.tarif, prixMontant: services.prixMontant, prixDevise: services.prixDevise })
    .from(services)
    .innerJoin(classes, eq(classes.id, services.id))
    .where(lte(classes.rang, FICHE_SERVICES_MAX))
    .orderBy(services.vitrineId, classes.rang)
  return grouper(lignes, (l) => l.vitrineId)
}

function grouper<T>(lignes: T[], cle: (ligne: T) => string): Map<string, T[]> {
  const parCle = new Map<string, T[]>()
  for (const ligne of lignes) parCle.set(cle(ligne), [...(parCle.get(cle(ligne)) ?? []), ligne])
  return parCle
}

/** Fiches des vitrines données, dans le même ordre. Deux requêtes au total, quel que soit leur nombre. */
export async function chargerFiches(lignes: LigneFicheExplorer[]): Promise<FicheProfessionnelExplorerDTO[]> {
  if (lignes.length === 0) return []
  const ids = lignes.map((l) => l.id)
  const [reals, servs] = await Promise.all([realisationsParVitrine(ids), servicesParVitrine(ids)])
  return lignes.map((l) => toFicheProfessionnelResource(l, reals.get(l.id) ?? [], servs.get(l.id) ?? []))
}
