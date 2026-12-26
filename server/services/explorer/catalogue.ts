// Explorer v1 : réalisations de l'accueil, liste des professionnels et liste des services. Chaque lecture passe par `sqlVitrineExplorable`
// (une vitrine visible, jamais une autre) ; une requête (jointure) par liste, un comptage à côté. Valeurs toujours en paramètres liés.
// Ordre : aucun classement payant ni critère de plan. Une page hors bornes (au-delà de la dernière) rend une liste vide, comme la recherche.
import { and, asc, desc, eq, getTableColumns, inArray, sql } from 'drizzle-orm'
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
import { ACCUEIL_PAR_VITRINE_MAX, RAYON_PAR_VITRINE_MAX, RAYON_SERVICES_MAX, SERVICES_GRATUITS_MAX } from '../../../shared/dto/explorer'
import type {
  CarteRealisationExplorerDTO,
  CarteServiceExplorerDTO,
  PageProfessionnelsExplorerDTO,
  PageServicesExplorerDTO,
  RayonServicesExplorerDTO,
  TrancheBudgetExplorerDTO,
} from '../../../shared/dto/explorer'
import type { ProfessionnelsExplorerQuery, ServicesExplorerQuery } from '../../../shared/schemas/explorer'
import { explorerVilles, medias, realisations, services, vitrines } from '../../../shared/db/schema'
import { toCarteRealisationResource, toCarteServiceResource } from '../../resources/explorer'
import { toMediaResource } from '../../resources/media'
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

/** Domaine (niveau 1) de chaque catégorie active, elle-même comprise : jointure `domaine_service.categorie_id = vitrines.explorer_metier_id`. */
const sqlDomaines = sql`(
  WITH RECURSIVE arbre AS (
    SELECT id, slug, libelle, ordre FROM explorer_categories WHERE niveau = 1 AND actif
    UNION ALL
    SELECT c.id, a.slug, a.libelle, a.ordre FROM explorer_categories c JOIN arbre a ON c.parent_id = a.id WHERE c.actif
  ) SELECT id AS categorie_id, slug, libelle, ordre FROM arbre) AS domaine_service`
const sqlMemeDomaine = sql`domaine_service.categorie_id = ${vitrines.explorerMetierId}`

/** Lignes de services actifs des vitrines visibles. Image : celle du service seulement, `null` sinon (jamais la photo de la vitrine). */
async function lireLignesServices(where: SQL | undefined, ordre: SQL[], limite: number, decalage: number): Promise<Array<{ id: string, carte: CarteServiceExplorerDTO }>> {
  const mediaService = alias(medias, 'media_service')
  const mediaPortrait = alias(medias, 'media_portrait')
  const lignes = await db.select({
    id: services.id,
    slug: services.slug,
    titre: services.titre,
    inclus: services.inclus,
    dureeMin: services.dureeMin,
    tarif: services.tarif,
    prixMontant: services.prixMontant,
    prixDevise: services.prixDevise,
    imageService: getTableColumns(mediaService),
    vitrine: colonnesVitrineLiee,
    portrait: getTableColumns(mediaPortrait),
    pays: sql<string>`upper(btrim(${vitrines.pays}))`,
    villeSlug: explorerVilles.slug,
    domaineSlug: sql<string | null>`domaine_service.slug`,
    domaineLibelle: sql<string | null>`domaine_service.libelle`,
  })
    .from(services)
    .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
    .innerJoin(mediaPortrait, eq(mediaPortrait.id, vitrines.photoMediaId))
    .leftJoin(explorerVilles, and(eq(explorerVilles.id, vitrines.explorerVilleId), eq(explorerVilles.actif, true), sql`${explorerVilles.paysCode} = upper(btrim(${vitrines.pays}))`))
    .leftJoin(sqlDomaines, sqlMemeDomaine)
    .leftJoin(mediaService, eq(mediaService.id, services.imageMediaId))
    .where(where)
    .orderBy(...ordre)
    .limit(limite)
    .offset(decalage)
  return lignes.map(({ id, imageService, portrait, pays, villeSlug, domaineSlug, domaineLibelle, ...ligne }) => {
    const carte = toCarteServiceResource({ ...ligne, image: imageService?.id == null ? null : imageService })
    return {
      id,
      carte: {
        ...carte,
        vitrine: { ...carte.vitrine, photo: toMediaResource(portrait), pays, villeSlug },
        domaine: domaineSlug === null || domaineLibelle === null ? null : { slug: domaineSlug, libelle: domaineLibelle },
      },
    }
  })
}

async function lireCartesServices(where: SQL | undefined, ordre: SQL[], limite: number, decalage: number): Promise<CarteServiceExplorerDTO[]> {
  return (await lireLignesServices(where, ordre, limite, decalage)).map(({ carte }) => carte)
}

/**
 * Rayons de la page Services : pour chaque domaine, au plus RAYON_SERVICES_MAX services (RAYON_PAR_VITRINE_MAX par vitrine). Les services illustrés
 * d'abord (gratuits à la fin), puis une rotation du jour : aucun classement payant ni critère de plan. Deux lectures au total, quel que soit le nombre de domaines.
 */
async function listerRayons(now: Date): Promise<RayonServicesExplorerDTO[]> {
  // Les services gratuits ont leur propre rubrique : ils passent en dernier ici, sans disparaître d'un domaine qui n'a qu'eux.
  const rotation = sql`(${services.tarif} = 'gratuit'), (${services.imageMediaId} IS NULL), md5(${services.id} || ${now.toISOString().slice(0, 10)}), ${services.id}`
  const parVitrine = db.select({
    id: services.id,
    domaine: sql<string>`domaine_service.slug`.as('domaine'),
    libelle: sql<string>`domaine_service.libelle`.as('domaine_libelle'),
    ordre: sql<number>`domaine_service.ordre`.as('domaine_ordre'),
    nombre: sql<number>`(count(*) OVER (PARTITION BY domaine_service.slug))::int`.as('nombre'),
    rang: sql<number>`row_number() OVER (PARTITION BY ${services.vitrineId} ORDER BY ${rotation})`.as('rang_vitrine'),
    priorite: sql<number>`(CASE WHEN ${services.tarif} = 'gratuit' THEN 2 WHEN ${services.imageMediaId} IS NULL THEN 1 ELSE 0 END)`.as('priorite'),
    cle: sql<string>`md5(${services.id} || ${now.toISOString().slice(0, 10)})`.as('cle_rotation'),
  })
    .from(services)
    .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
    .innerJoin(sqlDomaines, sqlMemeDomaine)
    .where(and(eq(services.actif, true), sqlVitrineExplorable(now)))
    .as('par_vitrine')
  const parDomaine = db.select({
    id: parVitrine.id,
    domaine: parVitrine.domaine,
    libelle: parVitrine.libelle,
    ordre: parVitrine.ordre,
    nombre: parVitrine.nombre,
    rang: sql<number>`row_number() OVER (PARTITION BY ${parVitrine.domaine} ORDER BY ${parVitrine.rang}, ${parVitrine.priorite}, ${parVitrine.cle}, ${parVitrine.id})`.as('rang_domaine'),
  })
    .from(parVitrine)
    .where(sql`${parVitrine.rang} <= ${RAYON_PAR_VITRINE_MAX}`)
    .as('par_domaine')
  const choix = await db.select().from(parDomaine).where(sql`${parDomaine.rang} <= ${RAYON_SERVICES_MAX}`).orderBy(asc(parDomaine.ordre), asc(parDomaine.libelle), asc(parDomaine.rang))
  if (choix.length === 0) return []
  const lignes = await lireLignesServices(inArray(services.id, choix.map((c) => c.id)), [asc(services.id)], choix.length, 0)
  const parId = new Map(lignes.map(({ id, carte }) => [id, carte]))
  const rayons = new Map<string, RayonServicesExplorerDTO>()
  for (const { id, domaine, libelle, nombre } of choix) {
    const carte = parId.get(id)
    if (carte === undefined) continue
    const rayon = rayons.get(domaine) ?? { slug: domaine, libelle, nombre, services: [] }
    rayon.services.push(carte)
    rayons.set(domaine, rayon)
  }
  return [...rayons.values()]
}

/** Services actifs des vitrines visibles. */
export async function listerServices(requete: ServicesExplorerQuery, now: Date): Promise<PageServicesExplorerDTO> {
  const where = and(eq(services.actif, true), sqlVitrineExplorable(now), requete.tranche === undefined ? undefined : sqlTranche(requete.tranche))
  // La couverture (rayons par domaine, gratuits) n'accompagne que la première page sans tranche.
  const couverture = requete.page === 1 && requete.tranche === undefined
  const [[comptage], cartes, tranches, rayons, gratuits] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` })
      .from(services)
      .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
      .where(where),
    lireCartesServices(where, ordreServices(requete.tri), EXPLORER_PAR_PAGE, (requete.page - 1) * EXPLORER_PAR_PAGE),
    // Les tranches ne servent qu'à la première page : le client garde celles qu'il a déjà pour les suivantes (`[]`).
    requete.page === 1 ? compterTranches(now) : Promise.resolve([]),
    couverture ? listerRayons(now) : undefined,
    couverture ? lireCartesServices(and(where, eq(services.tarif, 'gratuit')), ordreServices('recents'), SERVICES_GRATUITS_MAX, 0) : undefined,
  ])
  const total = comptage?.total ?? 0
  return { services: cartes, total, page: requete.page, pages: pagesExplorer(total), tranches, ...(rayons === undefined ? {} : { rayons }), ...(gratuits === undefined ? {} : { gratuits }) }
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
