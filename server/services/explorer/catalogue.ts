// Explorer v1 : réalisations de l'accueil, liste des professionnels et liste des services. Chaque lecture passe par `sqlVitrineExplorable`
// (une vitrine visible, jamais une autre) ; une requête (jointure) par liste, un comptage à côté. Valeurs toujours en paramètres liés.
// Ordre : aucun classement payant ni critère de plan. Page au-delà de la dernière : 404 pour les services (comme les lieux), liste vide pour les professionnels.
import { and, asc, desc, eq, getTableColumns, inArray, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'
import {
  EXPLORER_BUDGET_PALIER_BAS,
  EXPLORER_BUDGET_PALIER_HAUT,
  EXPLORER_PAR_PAGE,
  EXPLORER_REALISATIONS_ACCUEIL,
  EXPLORER_TRANCHES,
  normaliserTerme,
  pagesExplorer,
} from '../../../shared/explorer'
import type { ExplorerTranche } from '../../../shared/explorer'
import { racineTerme } from '../../../shared/explorer-termes'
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
import { NotFoundError } from '../../exceptions/http'
import { toCarteRealisationResource, toCarteServiceResource, toDomaineResource } from '../../resources/explorer'
import { toMediaResource } from '../../resources/media'
import { db } from '../../utils/db'
import { colonnesFiche, colonnesVitrineLiee } from './colonnes'
import { ENTRELACEMENT_SURCHARGE, composerRangee } from './entrelacement'
import { lireFacettes } from './facettes'
import { chargerFiches } from './fiches'
import { sqlArbreDomaines, sqlDejaMontree, sqlFiltreDomaine, sqlFiltreLieu } from './filtres'
import { echapperLike, motsUtiles, sqlRacineTerme } from './pertinence'
import { sqlPrixEnFrancs } from './prix'
import { lirePhotosDomaines } from './realisations'
import { sqlRotation } from './rotation'
import { sqlVitrineExplorable } from './visibilite'

/** Clé de tri insensible à la casse et aux accents (comme le reste d'Explorer). */
function cleTri(colonne: SQL | AnyPgColumn): SQL {
  return sql`lower(f_unaccent(coalesce(${colonne}, '')))`
}

// ─── Réalisations de l'accueil ──────────────────────────────────────────────────────────────────────────────────

/** Dernières réalisations ACTIVES avec image, des vitrines visibles : au plus ACCUEIL_PAR_VITRINE_MAX par vitrine, entrelacées, les vitrines `dejaMontrees` en dernier recours. */
export async function listerRealisationsAccueil(now: Date, dejaMontrees: ReadonlySet<string>): Promise<CarteRealisationExplorerDTO[]> {
  const lignes = await db
    .select({ slug: realisations.slug, titre: realisations.titre, image: getTableColumns(medias), vitrine: colonnesVitrineLiee })
    .from(realisations)
    .innerJoin(vitrines, eq(vitrines.id, realisations.vitrineId))
    .innerJoin(medias, eq(medias.id, realisations.imageMediaId))
    .where(and(eq(realisations.actif, true), sqlVitrineExplorable(now)))
    .orderBy(sqlDejaMontree(dejaMontrees), desc(realisations.createdAt), desc(realisations.id))
    .limit(EXPLORER_REALISATIONS_ACCUEIL * ENTRELACEMENT_SURCHARGE)
  return composerRangee(lignes.map(toCarteRealisationResource), dejaMontrees, ACCUEIL_PAR_VITRINE_MAX, EXPLORER_REALISATIONS_ACCUEIL)
}

// ─── Professionnels ─────────────────────────────────────────────────────────────────────────────────────────────

/** Rang du domaine dans la taxonomie ; NULL (en dernier) pour un métier non rattaché. */
const sqlDomaineDe = (colonne: 'slug' | 'ordre'): SQL => sql`(SELECT ${sql.raw(colonne)} FROM (${sqlArbreDomaines}) AS arbre_tri WHERE categorie_id = ${vitrines.explorerMetierId})`

/** Chaque mot figure dans le nom ou le métier affiché, tel quel ou au féminin / pluriel près. */
function sqlNomOuMetier(saisie: string | undefined): SQL | undefined {
  if (saisie === undefined) return undefined
  const texte = sql`${vitrines.prenom} || ' ' || ${vitrines.nom} || ' ' || ${vitrines.metier}`
  return and(...motsUtiles(normaliserTerme(saisie)).map((mot) => {
    const racine = racineTerme(mot)
    const telQuel = sql`lower(f_unaccent(${texte})) LIKE ${`%${echapperLike(mot)}%`}`
    return racine === '' ? telQuel : sql`(${telQuel} OR ${sqlRacineTerme(texte)} LIKE ${`%${racine}%`})`
  }))
}

function ordreProfessionnels(tri: ProfessionnelsExplorerQuery['tri']): SQL[] {
  // Nom = nom de famille puis prénom (répertoire) ; la clé choisie vient d'abord, puis nom, puis username : ordre total et stable.
  const parNom = [asc(cleTri(vitrines.nom)), asc(cleTri(vitrines.prenom)), asc(vitrines.username)]
  if (tri === 'metier') return [asc(cleTri(vitrines.metier)), ...parNom]
  if (tri === 'ville') return [asc(cleTri(vitrines.ville)), ...parNom]
  if (tri === 'domaine') return [sql`${sqlDomaineDe('ordre')} ASC NULLS LAST`, sql`${sqlDomaineDe('slug')} ASC NULLS LAST`, ...parNom]
  return parNom
}

const GROUPE_NON_ALPHABETIQUE = '#'
const LETTRE = /^[a-z]$/

/** Lettre A–Z (majuscule, sans accent) du nom de famille, avec la normalisation du tri ; '#' sinon. */
export function lettreDuNom(nom: string): string {
  const premiere = normaliserTerme(nom).charAt(0)
  return LETTRE.test(premiere) ? premiere.toUpperCase() : GROUPE_NON_ALPHABETIQUE
}

function groupeDe(tri: ProfessionnelsExplorerQuery['tri'], ligne: { nom: string, metier: string, ville: string | null }, domaine: string | null): string | null {
  // Clé opaque : même normalisation que le tri (casse et accents ignorés), pour que deux écritures d'un même métier ou d'une même ville se confondent.
  if (tri === 'metier') return normaliserTerme(ligne.metier)
  if (tri === 'ville') return ligne.ville === null ? null : normaliserTerme(ligne.ville)
  if (tri === 'domaine') return domaine
  return lettreDuNom(ligne.nom)
}

/** Vitrines visibles qui vérifient les filtres, ordonnées par `tri`, paginées, avec leurs facettes. */
export async function listerProfessionnels(requete: ProfessionnelsExplorerQuery, now: Date): Promise<PageProfessionnelsExplorerDTO> {
  const base = and(sqlVitrineExplorable(now), sqlNomOuMetier(requete.q))
  const where = and(base, sqlFiltreDomaine(requete.domaine), sqlFiltreLieu(requete))
  const [[comptage], lignes, facettes] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` }).from(vitrines).where(where),
    db.select(colonnesFiche)
      .from(vitrines)
      .innerJoin(medias, eq(medias.id, vitrines.photoMediaId))
      .where(where)
      .orderBy(...ordreProfessionnels(requete.tri))
      .limit(EXPLORER_PAR_PAGE)
      .offset((requete.page - 1) * EXPLORER_PAR_PAGE),
    lireFacettes('vitrines', base, requete),
  ])
  const total = comptage?.total ?? 0
  const fiches = await chargerFiches(lignes)
  const groupes = lignes.map((l, i) => groupeDe(requete.tri, l, fiches[i]?.domaine?.slug ?? null))
  return { vitrines: fiches, groupes, total, page: requete.page, pages: pagesExplorer(total), facettes }
}

// ─── Services ───────────────────────────────────────────────────────────────────────────────────────────────────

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
  // Prix : les prix comparables (XAF, XOF) d'abord, puis chaque autre devise à part (centimes), puis gratuits et sur devis.
  const rang = sql`CASE WHEN ${sqlPrixEnFrancs()} THEN 0 WHEN ${services.tarif} = 'payant' THEN 1 ELSE 2 END`
  const prix = tri === 'prix-asc' ? asc(services.prixMontant) : desc(services.prixMontant)
  const devise = sql`CASE WHEN ${sqlPrixEnFrancs()} THEN '' ELSE ${services.prixDevise} END`
  return [asc(rang), asc(devise), prix, desc(services.createdAt), desc(services.id)]
}

/** Compteurs des trois tranches sous les autres filtres (`where` : tout sauf la tranche), en un seul passage. */
async function compterTranches(where: SQL | undefined): Promise<TrancheBudgetExplorerDTO[]> {
  const [ligne] = await db
    .select({
      bas: sql<number>`count(*) FILTER (WHERE ${sqlTranche('moins-25000')})::int`,
      milieu: sql<number>`count(*) FILTER (WHERE ${sqlTranche('25000-100000')})::int`,
      haut: sql<number>`count(*) FILTER (WHERE ${sqlTranche('plus-100000')})::int`,
    })
    .from(services)
    .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
    .where(where)
  const nombres: Record<ExplorerTranche, number> = { 'moins-25000': ligne?.bas ?? 0, '25000-100000': ligne?.milieu ?? 0, 'plus-100000': ligne?.haut ?? 0 }
  return EXPLORER_TRANCHES.map((cle) => ({ cle, nombre: nombres[cle] }))
}

/** Jointure du domaine : `domaine_service.categorie_id = vitrines.explorer_metier_id`. */
const sqlDomaines = sql`(${sqlArbreDomaines}) AS domaine_service`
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
        domaine: toDomaineResource(domaineSlug, domaineLibelle),
      },
    }
  })
}

async function lireCartesServices(where: SQL | undefined, ordre: SQL[], limite: number, decalage: number): Promise<CarteServiceExplorerDTO[]> {
  return (await lireLignesServices(where, ordre, limite, decalage)).map(({ carte }) => carte)
}

/**
 * Rayons de la page Services : pour chaque domaine, au plus RAYON_SERVICES_MAX services (RAYON_PAR_VITRINE_MAX par vitrine). Les services illustrés
 * d'abord (gratuits à la fin), puis une rotation du jour : aucun classement payant ni critère de plan. Trois lectures au total, quel que soit le nombre de domaines.
 */
async function listerRayons(now: Date): Promise<RayonServicesExplorerDTO[]> {
  // Les services gratuits ont leur propre rubrique : ils passent en dernier ici, sans disparaître d'un domaine qui n'a qu'eux.
  const rotation = sql`(${services.tarif} = 'gratuit'), (${services.imageMediaId} IS NULL), ${sqlRotation(services.id, now)}, ${services.id}`
  const parVitrine = db.select({
    id: services.id,
    domaine: sql<string>`domaine_service.slug`.as('domaine'),
    libelle: sql<string>`domaine_service.libelle`.as('domaine_libelle'),
    ordre: sql<number>`domaine_service.ordre`.as('domaine_ordre'),
    nombre: sql<number>`(count(*) OVER (PARTITION BY domaine_service.slug))::int`.as('nombre'),
    rang: sql<number>`row_number() OVER (PARTITION BY ${services.vitrineId} ORDER BY ${rotation})`.as('rang_vitrine'),
    priorite: sql<number>`(CASE WHEN ${services.tarif} = 'gratuit' THEN 2 WHEN ${services.imageMediaId} IS NULL THEN 1 ELSE 0 END)`.as('priorite'),
    cle: sql<string>`${sqlRotation(services.id, now)}`.as('cle_rotation'),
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
  const [lignes, photos] = await Promise.all([
    lireLignesServices(inArray(services.id, choix.map((c) => c.id)), [asc(services.id)], choix.length, 0),
    lirePhotosDomaines(now),
  ])
  const parId = new Map(lignes.map(({ id, carte }) => [id, carte]))
  const rayons = new Map<string, RayonServicesExplorerDTO>()
  for (const { id, domaine, libelle, nombre } of choix) {
    const carte = parId.get(id)
    if (carte === undefined) continue
    const photo = photos.get(domaine)
    const rayon = rayons.get(domaine) ?? { slug: domaine, libelle, nombre, ...(photo === undefined ? {} : { photo }), services: [] }
    rayon.services.push(carte)
    rayons.set(domaine, rayon)
  }
  return [...rayons.values()]
}

/** Services actifs des vitrines visibles qui vérifient les filtres, avec leurs facettes. 404 au-delà de la dernière page. */
export async function listerServices(requete: ServicesExplorerQuery, now: Date): Promise<PageServicesExplorerDTO> {
  const visibles = and(eq(services.actif, true), sqlVitrineExplorable(now))
  const parLieuEtDomaine = and(visibles, sqlFiltreDomaine(requete.domaine), sqlFiltreLieu(requete))
  const parTranche = requete.tranche === undefined ? undefined : sqlTranche(requete.tranche)
  const where = and(parLieuEtDomaine, parTranche)
  // La couverture (rayons par domaine, gratuits) n'accompagne que la première page sans aucun filtre.
  const filtree = [requete.tranche, requete.domaine, requete.pays, requete.ville].some((filtre) => filtre !== undefined)
  const couverture = requete.page === 1 && !filtree
  const [[comptage], cartes, tranches, facettes, rayons, gratuits] = await Promise.all([
    db.select({ total: sql<number>`count(*)::int` })
      .from(services)
      .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
      .where(where),
    lireCartesServices(where, ordreServices(requete.tri), EXPLORER_PAR_PAGE, (requete.page - 1) * EXPLORER_PAR_PAGE),
    compterTranches(parLieuEtDomaine),
    lireFacettes('services', and(visibles, parTranche), requete),
    couverture ? listerRayons(now) : undefined,
    couverture ? lireCartesServices(and(where, eq(services.tarif, 'gratuit')), ordreServices('recents'), SERVICES_GRATUITS_MAX, 0) : undefined,
  ])
  const total = comptage?.total ?? 0
  const pages = pagesExplorer(total)
  if (requete.page > pages) throw new NotFoundError('SERVICE_INTROUVABLE')
  return {
    services: cartes,
    total,
    page: requete.page,
    pages,
    // Champ historique : première page seulement. `facettes.tranches` est sur toutes les pages.
    tranches: requete.page === 1 ? tranches : [],
    facettes: { ...facettes, tranches },
    ...(rayons === undefined ? {} : { rayons }),
    ...(gratuits === undefined ? {} : { gratuits }),
  }
}

/**
 * Au plus `limite` services récents (carrousel de l'accueil) : même lecture et même ordre que « récents », ACCUEIL_PAR_VITRINE_MAX par vitrine, entrelacés, les
 * vitrines `dejaMontrees` en dernier recours.
 */
export async function listerServicesRecents(now: Date, limite: number, dejaMontrees: ReadonlySet<string>): Promise<CarteServiceExplorerDTO[]> {
  const ordre = [sqlDejaMontree(dejaMontrees), ...ordreServices('recents')]
  const cartes = await lireCartesServices(and(eq(services.actif, true), sqlVitrineExplorable(now)), ordre, limite * ENTRELACEMENT_SURCHARGE, 0)
  return composerRangee(cartes, dejaMontrees, ACCUEIL_PAR_VITRINE_MAX, limite)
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
