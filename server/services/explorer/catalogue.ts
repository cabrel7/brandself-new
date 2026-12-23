// Explorer v1 : réalisations de l'accueil, liste des professionnels et liste des services. Chaque lecture passe par `sqlVitrineExplorable`
// (une vitrine visible, jamais une autre) ; une requête (jointure) par liste, un comptage à côté. Valeurs toujours en paramètres liés.
// Ordre : aucun classement payant ni critère de plan. Une page hors bornes (au-delà de la dernière) rend une liste vide, comme la recherche.
import { and, asc, desc, eq, getTableColumns, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'
import {
  EXPLORER_BUDGET_PALIER_BAS,
  EXPLORER_BUDGET_PALIER_HAUT,
  EXPLORER_DEVISES_BUDGET,
  EXPLORER_PAR_PAGE,
  EXPLORER_REALISATIONS_ACCUEIL,
  EXPLORER_TRANCHES,
  normaliserTerme,
  pagesExplorer,
} from '../../../shared/explorer'
import type { ExplorerTranche } from '../../../shared/explorer'
import { ACCUEIL_PAR_VITRINE_MAX } from '../../../shared/dto/explorer'
import type {
  CarteRealisationExplorerDTO,
  CarteServiceExplorerDTO,
  PageProfessionnelsExplorerDTO,
  PageServicesExplorerDTO,
  TrancheBudgetExplorerDTO,
} from '../../../shared/dto/explorer'
import type { ProfessionnelsExplorerQuery, ServicesExplorerQuery } from '../../../shared/schemas/explorer'
import { medias, realisations, services, vitrines } from '../../../shared/db/schema'
import { toCarteRealisationResource, toCarteServiceResource } from '../../resources/explorer'
import { db } from '../../utils/db'
import { colonnesFiche } from './colonnes'
import { ENTRELACEMENT_SURCHARGE, entrelacerParVitrine } from './entrelacement'
import { chargerFiches } from './fiches'
import { sqlVitrineExplorable } from './visibilite'

const colonnesVitrineLiee = {
  username: vitrines.username,
  titre: vitrines.titre,
  prenom: vitrines.prenom,
  nom: vitrines.nom,
  metier: vitrines.metier,
  ville: vitrines.ville,
}

/** Clé de tri insensible à la casse et aux accents (comme le reste d'Explorer). */
function cleTri(colonne: SQL | AnyPgColumn): SQL {
  return sql`lower(f_unaccent(coalesce(${colonne}, '')))`
}

// ─── Réalisations de l'accueil ──────────────────────────────────────────────────────────────────────────────────

/** Dernières réalisations ACTIVES avec image, des vitrines visibles : au plus ACCUEIL_PAR_VITRINE_MAX par vitrine, entrelacées entre vitrines. */
export async function listerRealisationsAccueil(now: Date): Promise<CarteRealisationExplorerDTO[]> {
  const lignes = await db
    .select({ slug: realisations.slug, titre: realisations.titre, image: getTableColumns(medias), vitrine: colonnesVitrineLiee })
    .from(realisations)
    .innerJoin(vitrines, eq(vitrines.id, realisations.vitrineId))
    .innerJoin(medias, eq(medias.id, realisations.imageMediaId))
    .where(and(eq(realisations.actif, true), sqlVitrineExplorable(now)))
    .orderBy(desc(realisations.createdAt), desc(realisations.id))
    .limit(EXPLORER_REALISATIONS_ACCUEIL * ENTRELACEMENT_SURCHARGE)
  return entrelacerParVitrine(lignes.map(toCarteRealisationResource), ACCUEIL_PAR_VITRINE_MAX, EXPLORER_REALISATIONS_ACCUEIL)
}

// ─── Professionnels ─────────────────────────────────────────────────────────────────────────────────────────────

function ordreProfessionnels(tri: ProfessionnelsExplorerQuery['tri']): SQL[] {
  // Nom = nom de famille puis prénom (répertoire) ; la clé choisie vient d'abord, puis nom, puis username : ordre total et stable.
  const parNom = [asc(cleTri(vitrines.nom)), asc(cleTri(vitrines.prenom)), asc(vitrines.username)]
  if (tri === 'metier') return [asc(cleTri(vitrines.metier)), ...parNom]
  if (tri === 'ville') return [asc(cleTri(vitrines.ville)), ...parNom]
  return parNom
}

const GROUPE_NON_ALPHABETIQUE = '#'
const LETTRE = /^[a-z]$/

/** Lettre A–Z (majuscule, sans accent) du nom de famille, avec la normalisation du tri ; '#' sinon. */
export function lettreDuNom(nom: string): string {
  const premiere = normaliserTerme(nom).charAt(0)
  return LETTRE.test(premiere) ? premiere.toUpperCase() : GROUPE_NON_ALPHABETIQUE
}

function groupeDe(tri: ProfessionnelsExplorerQuery['tri'], ligne: { nom: string, metier: string, ville: string | null }): string | null {
  // Clé opaque : même normalisation que le tri (casse et accents ignorés), pour que deux écritures d'un même métier ou d'une même ville se confondent.
  if (tri === 'metier') return normaliserTerme(ligne.metier)
  if (tri === 'ville') return ligne.ville === null ? null : normaliserTerme(ligne.ville)
  return lettreDuNom(ligne.nom)
}

/** Toutes les vitrines visibles, ordonnées par `tri`, paginées. */
export async function listerProfessionnels(requete: ProfessionnelsExplorerQuery, now: Date): Promise<PageProfessionnelsExplorerDTO> {
  const where = sqlVitrineExplorable(now)
  const [[comptage], lignes] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(vitrines).where(where),
    db.select(colonnesFiche)
      .from(vitrines)
      .innerJoin(medias, eq(medias.id, vitrines.photoMediaId))
      .where(where)
      .orderBy(...ordreProfessionnels(requete.tri))
      .limit(EXPLORER_PAR_PAGE)
      .offset((requete.page - 1) * EXPLORER_PAR_PAGE),
  ])
  const total = comptage?.total ?? 0
  return { vitrines: await chargerFiches(lignes), groupes: lignes.map((l) => groupeDe(requete.tri, l)), total, page: requete.page, pages: pagesExplorer(total) }
}

// ─── Services ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Service payant dont le prix est comparable (XAF ou XOF, en francs) : seul à entrer dans une tranche. */
function sqlPrixEnFrancs(): SQL {
  const devises = sql.join(EXPLORER_DEVISES_BUDGET.map((d) => sql`${d}`), sql`, `)
  return sql`(${services.tarif} = 'payant' AND ${services.prixMontant} IS NOT NULL AND ${services.prixDevise} IN (${devises}))`
}

function sqlTranche(tranche: ExplorerTranche): SQL {
  const base = sqlPrixEnFrancs()
  if (tranche === 'moins-25000') return sql`(${base} AND ${services.prixMontant} < ${EXPLORER_BUDGET_PALIER_BAS})`
  if (tranche === '25000-100000') {
    return sql`(${base} AND ${services.prixMontant} >= ${EXPLORER_BUDGET_PALIER_BAS} AND ${services.prixMontant} <= ${EXPLORER_BUDGET_PALIER_HAUT})`
  }
  return sql`(${base} AND ${services.prixMontant} > ${EXPLORER_BUDGET_PALIER_HAUT})`
}

function ordreServices(tri: ServicesExplorerQuery['tri']): SQL[] {
  if (tri === 'recents') return [desc(services.createdAt), desc(services.id)]
  // Prix : les prix comparables (XAF, XOF) d'abord, puis les autres devises, puis gratuits et sur devis (jamais mêlés à un prix en centimes).
  const rang = sql`CASE WHEN ${sqlPrixEnFrancs()} THEN 0 WHEN ${services.tarif} = 'payant' THEN 1 ELSE 2 END`
  const prix = tri === 'prix-asc' ? asc(services.prixMontant) : desc(services.prixMontant)
  return [asc(rang), prix, desc(services.createdAt), desc(services.id)]
}

/** Compteurs des trois tranches sur l'ensemble des services actifs visibles (hors filtre de tranche), en un seul passage. */
async function compterTranches(now: Date): Promise<TrancheBudgetExplorerDTO[]> {
  const [ligne] = await db
    .select({
      bas: sql<number>`count(*) FILTER (WHERE ${sqlTranche('moins-25000')})::int`,
      milieu: sql<number>`count(*) FILTER (WHERE ${sqlTranche('25000-100000')})::int`,
      haut: sql<number>`count(*) FILTER (WHERE ${sqlTranche('plus-100000')})::int`,
    })
    .from(services)
    .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
    .where(and(eq(services.actif, true), sqlVitrineExplorable(now)))
  const nombres: Record<ExplorerTranche, number> = { 'moins-25000': ligne?.bas ?? 0, '25000-100000': ligne?.milieu ?? 0, 'plus-100000': ligne?.haut ?? 0 }
  return EXPLORER_TRANCHES.map((cle) => ({ cle, nombre: nombres[cle] }))
}

/** Lignes de services actifs des vitrines visibles. Image : celle du service seulement, `null` sinon (jamais la photo de la vitrine). */
async function lireCartesServices(where: SQL | undefined, ordre: SQL[], limite: number, decalage: number): Promise<CarteServiceExplorerDTO[]> {
  const mediaService = alias(medias, 'media_service')
  const lignes = await db.select({
    slug: services.slug,
    titre: services.titre,
    inclus: services.inclus,
    dureeMin: services.dureeMin,
    tarif: services.tarif,
    prixMontant: services.prixMontant,
    prixDevise: services.prixDevise,
    imageService: getTableColumns(mediaService),
    vitrine: colonnesVitrineLiee,
  })
    .from(services)
    .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
    .leftJoin(mediaService, eq(mediaService.id, services.imageMediaId))
    .where(where)
    .orderBy(...ordre)
    .limit(limite)
    .offset(decalage)
  return lignes.map(({ imageService, ...ligne }) => toCarteServiceResource({ ...ligne, image: imageService?.id == null ? null : imageService }))
}

/** Services actifs des vitrines visibles. */
export async function listerServices(requete: ServicesExplorerQuery, now: Date): Promise<PageServicesExplorerDTO> {
  const where = and(eq(services.actif, true), sqlVitrineExplorable(now), requete.tranche === undefined ? undefined : sqlTranche(requete.tranche))
  const [[comptage], cartes, tranches] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` })
      .from(services)
      .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
      .where(where),
    lireCartesServices(where, ordreServices(requete.tri), EXPLORER_PAR_PAGE, (requete.page - 1) * EXPLORER_PAR_PAGE),
    // Les tranches ne servent qu'à la première page : le client garde celles qu'il a déjà pour les suivantes (`[]`).
    requete.page === 1 ? compterTranches(now) : Promise.resolve([]),
  ])
  const total = comptage?.total ?? 0
  return { services: cartes, total, page: requete.page, pages: pagesExplorer(total), tranches }
}

/** Au plus `limite` services récents (carrousel de l'accueil) : même lecture et même ordre que « récents », ACCUEIL_PAR_VITRINE_MAX par vitrine, entrelacés. */
export async function listerServicesRecents(now: Date, limite: number): Promise<CarteServiceExplorerDTO[]> {
  const cartes = await lireCartesServices(and(eq(services.actif, true), sqlVitrineExplorable(now)), ordreServices('recents'), limite * ENTRELACEMENT_SURCHARGE, 0)
  return entrelacerParVitrine(cartes, ACCUEIL_PAR_VITRINE_MAX, limite)
}

/** Nombre de services actifs des vitrines visibles et date de leur dernière modification (sitemap). */
export async function statistiquesServices(now: Date): Promise<{ nombre: number, maj: string | null }> {
  const [ligne] = await db
    .select({ nombre: sql<number>`count(*)::int`, maj: sql<Date | null>`max(${services.updatedAt})` })
    .from(services)
    .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
    .where(and(eq(services.actif, true), sqlVitrineExplorable(now)))
  return { nombre: ligne?.nombre ?? 0, maj: ligne?.maj == null ? null : new Date(ligne.maj).toISOString() }
}
