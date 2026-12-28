// Explorer v1 : listes publiques (accueil, catégorie avec son sous-arbre, pays, ville). Chaque lecture passe par `sqlVitrineExplorable`.
// Ordre : rotation équitable du jour (rotation.ts) puis id, après le métier de la page s'il y en a un ; AUCUN classement payant ni critère de plan.
// Les nombres des enfants viennent des compteurs en cache (120 s) ; le total d'une page et son indexabilité sont comptés sur la requête même, pour que la réponse reste cohérente avec ses vitrines.
import { and, eq, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import {
  EXPLORER_NIVEAU_METIER,
  EXPLORER_NOUVEAUTES,
  EXPLORER_PAR_PAGE,
  listeIndexable,
  pagesExplorer,
} from '../../../shared/explorer'
import { racineTerme } from '../../../shared/explorer-termes'
import { ACCUEIL_VISAGES_MAX, LISTE_PAR_VITRINE_MAX, LISTE_REALISATIONS_MAX } from '../../../shared/dto/explorer'
import type { AccueilExplorerDTO, CarteVitrineDTO, ElementFilDTO, EnfantExplorerDTO, PageListeDTO, RealisationExplorerDTO } from '../../../shared/dto/explorer'
import { explorerCategories, explorerVilles, medias, pays, vitrines } from '../../../shared/db/schema'
import { NotFoundError } from '../../exceptions/http'
import { toCarteVitrineResource } from '../../resources/explorer'
import { db } from '../../utils/db'
import { EXPLORER_SERVICES_ACCUEIL } from '../../../shared/explorer-besoins'
import { lireALaUne } from './a-la-une'
import { lireEditorial } from './besoins'
import { listerRealisationsAccueil, listerServicesRecents } from './catalogue'
import { colonnesFiche } from './colonnes'
import { compteurDe, lireCompteurs } from './compteurs'
import { listerDomaines, listerLieux } from './facettes'
import type { LigneFicheExplorer } from './fiches'
import { sqlDansPays } from './filtres'
import { sqlContientMots, sqlRacineTerme } from './pertinence'
import { lireRealisations } from './realisations'
import { jourRotation, sqlRotation } from './rotation'
import { sqlVitrineExplorable } from './visibilite'

export interface LignesPage { lignes: LigneFicheExplorer[], total: number }
export interface CartesPage { cartes: CarteVitrineDTO[], total: number }
interface OptionsListe {
  /** Critères qui passent AVANT la rotation du jour (pertinence, métier de la page) ; elle ne départage que leurs égalités. */
  dabord?: SQL[]
  parPage?: number
}

/** Nombre de vitrines visibles qui vérifient `filtre`. */
export async function compterLignes(filtre: SQL | undefined, now: Date): Promise<number> {
  const [comptage] = await db.select({ total: sql<number>`count(*)::int` }).from(vitrines).where(and(sqlVitrineExplorable(now), filtre))
  return comptage?.total ?? 0
}

/** Une page de lignes (et le total) des vitrines visibles qui vérifient `filtre`. Ordre : `dabord`, rotation du jour, puis id. */
export async function listerLignes(filtre: SQL | undefined, page: number, now: Date, { dabord = [], parPage = EXPLORER_PAR_PAGE }: OptionsListe = {}): Promise<LignesPage> {
  const where = and(sqlVitrineExplorable(now), filtre)
  const total = await compterLignes(filtre, now)
  const lignes = await db
    .select(colonnesFiche)
    .from(vitrines)
    .innerJoin(medias, eq(medias.id, vitrines.photoMediaId))
    .where(where)
    .orderBy(...dabord, sqlRotation(vitrines.id, now), vitrines.id)
    .limit(parPage)
    .offset((page - 1) * parPage)
  return { lignes, total }
}

async function listerCartes(filtre: SQL | undefined, page: number, now: Date, options?: OptionsListe): Promise<CartesPage> {
  const { lignes, total } = await listerLignes(filtre, page, now, options)
  return { cartes: lignes.map(toCarteVitrineResource), total }
}

/** 0 si le métier AFFICHÉ de la vitrine porte le nom du métier de la page, 1 sinon (« Vidéaste » rattaché à « Photographe »). */
function sqlAutreMetier(libelle: string): SQL {
  return sql`(NOT ${sqlContientMots(sqlRacineTerme(sql`${vitrines.metier}`), sql`${racineTerme(libelle)}::text`)})::int`
}

/** Métiers rattachés des vitrines de TOUTE une liste, les plus nombreux d'abord. */
async function compterMetiers(filtre: SQL | undefined, now: Date): Promise<EnfantExplorerDTO[]> {
  const nombre = sql<number>`count(*)::int`
  return db
    .select({ slug: explorerCategories.slug, libelle: explorerCategories.libelle, nombre })
    .from(vitrines)
    .innerJoin(explorerCategories, and(eq(explorerCategories.id, vitrines.explorerMetierId), eq(explorerCategories.actif, true)))
    .where(and(sqlVitrineExplorable(now), filtre))
    .groupBy(explorerCategories.id)
    .orderBy(sql`count(*) DESC`, explorerCategories.libelle)
}

/** Quelques réalisations de TOUTE une liste, pas de la seule page affichée. */
function realisationsDeListe(filtre: SQL | undefined, now: Date): Promise<RealisationExplorerDTO[]> {
  return lireRealisations(filtre, now, { limite: LISTE_REALISATIONS_MAX, parVitrine: LISTE_PAR_VITRINE_MAX })
}

/** Sous-arbre d'une catégorie (elle-même comprise) : CTE récursive, paramétrée. */
function sqlDansSousArbre(categorieId: string): SQL {
  return sql`${vitrines.explorerMetierId} IN (
    WITH RECURSIVE sous AS (
      SELECT id FROM explorer_categories WHERE id = ${categorieId}
      UNION ALL
      SELECT c.id FROM explorer_categories c JOIN sous ON c.parent_id = sous.id
    ) SELECT id FROM sous)`
}

/** Enfants COMPLETS (0 vitrine compris) : `nombre` reste exact, l'interface décide d'afficher ou non le compteur. */
function enfants<T extends { id: string, slug: string, libelle: string }>(lignes: T[], nombre: (ligne: T) => number): EnfantExplorerDTO[] {
  return lignes.map((l) => ({ slug: l.slug, libelle: l.libelle, nombre: nombre(l) }))
}

// ─── Accueil ───────────────────────────────────────────────────────────────────────────────────────────────────

type RangeesAccueil = Pick<AccueilExplorerDTO, 'nouveautes' | 'aLaUne' | 'voisines' | 'realisations' | 'services'>

/**
 * Rangées de personnes, lues DANS L'ORDRE DE LA PAGE (voir `AccueilExplorerDTO`) : chacune évite les vitrines déjà montrées au-dessus, tant qu'il y en a d'autres.
 * Quatre lectures à la suite, donc ; l'accueil est gardé quelques secondes par nginx et par l'application.
 */
async function lireRangees(now: Date): Promise<RangeesAccueil> {
  const montrees = new Set<string>()
  const { cartes: nouveautes } = await listerCartes(undefined, 1, now, { dabord: [sql`${vitrines.explorerOuvertLe} DESC`, sql`${vitrines.id}`], parPage: EXPLORER_NOUVEAUTES })
  for (const { username } of nouveautes.slice(0, ACCUEIL_VISAGES_MAX)) montrees.add(username)
  const { aLaUne, voisines } = await lireALaUne(now, jourRotation(now), montrees)
  for (const fiche of [aLaUne, ...voisines]) if (fiche !== null) montrees.add(fiche.username)
  const realisations = await listerRealisationsAccueil(now, montrees)
  for (const { vitrine } of realisations) montrees.add(vitrine.username)
  return { nouveautes, aLaUne, voisines, realisations, services: await listerServicesRecents(now, EXPLORER_SERVICES_ACCUEIL, montrees) }
}

/** Accueil : tous les domaines actifs et tous les lieux ouverts (0 vitrine compris), nouveautés, réalisations, besoins, « À la une », services récents et sélections. */
export async function lireAccueil(now: Date): Promise<AccueilExplorerDTO> {
  const compteursPrets = lireCompteurs(now)
  const [compteurs, domaines, lieux, rangees, editorial] = await Promise.all([
    compteursPrets,
    listerDomaines(),
    compteursPrets.then((c) => listerLieux((code) => compteurDe(c.pays, code).nombre, (id) => compteurDe(c.villes, id).nombre)),
    lireRangees(now),
    compteursPrets.then(lireEditorial),
  ])
  return {
    domaines: enfants(domaines, (d) => compteurDe(compteurs.categories, d.id).nombre),
    lieux,
    ...rangees,
    besoins: editorial.besoins,
    selections: editorial.selections,
  }
}

// ─── Catégorie ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Page d'une catégorie (domaine, catégorie ou métier) : ses vitrines (sous-arbre), tous ses enfants actifs, son fil. Sans vitrine : 200 et liste vide. 404 si inconnue ou inactive, ou au-delà de la dernière page. */
export async function lireCategorie(slug: string, page: number, now: Date): Promise<PageListeDTO> {
  const [categorie] = await db.select().from(explorerCategories).where(and(eq(explorerCategories.slug, slug), eq(explorerCategories.actif, true))).limit(1)
  if (!categorie) throw new NotFoundError('CATEGORIE_INTROUVABLE')
  const filtre = sqlDansSousArbre(categorie.id)
  // Page d'un métier : la première place revient à quelqu'un de ce métier. Un domaine ou une catégorie réunit plusieurs métiers : rotation seule.
  const dabord = categorie.niveau === EXPLORER_NIVEAU_METIER ? [sqlAutreMetier(categorie.libelle)] : []
  const [{ cartes, total }, compteurs, realisations, toutes] = await Promise.all([
    listerCartes(filtre, page, now, { dabord }),
    lireCompteurs(now),
    realisationsDeListe(filtre, now),
    db.select().from(explorerCategories).where(eq(explorerCategories.actif, true)).orderBy(explorerCategories.ordre, explorerCategories.libelle),
  ])
  const pages = pagesExplorer(total)
  if (page > pages) throw new NotFoundError('CATEGORIE_INTROUVABLE')
  const parId = new Map(toutes.map((c) => [c.id, c]))
  const fil: ElementFilDTO[] = []
  for (let parent = categorie.parentId === null ? undefined : parId.get(categorie.parentId); parent !== undefined; parent = parent.parentId === null ? undefined : parId.get(parent.parentId)) {
    fil.unshift({ slug: parent.slug, libelle: parent.libelle })
  }
  return {
    titre: categorie.libelle,
    description: categorie.description,
    fil,
    enfants: enfants(toutes.filter((c) => c.parentId === categorie.id), (c) => compteurDe(compteurs.categories, c.id).nombre),
    vitrines: cartes,
    total,
    page,
    pages,
    indexable: listeIndexable(total, page),
    realisations,
  }
}

// ─── Lieux ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Pays ouvert à Explorer, sinon 404 (un pays fermé n'existe pas pour Explorer, même s'il compte des vitrines). */
async function lirePaysOuvert(code: string): Promise<{ code: string, libelle: string }> {
  const [ligne] = await db.select({ code: pays.code, libelle: pays.libelle }).from(pays).where(and(eq(pays.code, code.toUpperCase()), eq(pays.explorerOuvert, true))).limit(1)
  if (!ligne) throw new NotFoundError('LIEU_INTROUVABLE')
  return ligne
}

/** Page d'un pays ouvert : ses vitrines, toutes ses villes actives. Sans vitrine : 200 et liste vide. 404 si pays inconnu ou fermé, ou au-delà de la dernière page. */
export async function lireLieuPays(code: string, page: number, now: Date): Promise<PageListeDTO> {
  const lieu = await lirePaysOuvert(code)
  const filtre = sqlDansPays(lieu.code)
  const [{ cartes, total }, compteurs, realisations, metiersPresents, villes] = await Promise.all([
    listerCartes(filtre, page, now),
    lireCompteurs(now),
    realisationsDeListe(filtre, now),
    compterMetiers(filtre, now),
    db.select().from(explorerVilles).where(and(eq(explorerVilles.paysCode, lieu.code), eq(explorerVilles.actif, true))).orderBy(explorerVilles.libelle),
  ])
  const pages = pagesExplorer(total)
  if (page > pages) throw new NotFoundError('LIEU_INTROUVABLE')
  return {
    titre: lieu.libelle,
    description: null,
    fil: [],
    enfants: enfants(villes, (v) => compteurDe(compteurs.villes, v.id).nombre).sort((a, b) => b.nombre - a.nombre || a.libelle.localeCompare(b.libelle, 'fr')),
    vitrines: cartes,
    total,
    page,
    pages,
    indexable: listeIndexable(total, page),
    realisations,
    metiersPresents,
  }
}

/** Page d'une ville d'un pays ouvert. Sans vitrine : 200 et liste vide. 404 si la ville n'appartient pas à ce pays ou est inactive, ou au-delà de la dernière page. */
export async function lireLieuVille(code: string, slug: string, page: number, now: Date): Promise<PageListeDTO> {
  const lieu = await lirePaysOuvert(code)
  const [ville] = await db.select().from(explorerVilles).where(and(eq(explorerVilles.paysCode, lieu.code), eq(explorerVilles.slug, slug), eq(explorerVilles.actif, true))).limit(1)
  if (!ville) throw new NotFoundError('LIEU_INTROUVABLE')
  const filtre = and(sqlDansPays(lieu.code), eq(vitrines.explorerVilleId, ville.id))
  const [{ cartes, total }, realisations, metiersPresents] = await Promise.all([listerCartes(filtre, page, now), realisationsDeListe(filtre, now), compterMetiers(filtre, now)])
  const pages = pagesExplorer(total)
  if (page > pages) throw new NotFoundError('LIEU_INTROUVABLE')
  return {
    titre: ville.libelle,
    description: null,
    fil: [{ slug: lieu.code.toLowerCase(), libelle: lieu.libelle }],
    enfants: [],
    vitrines: cartes,
    total,
    page,
    pages,
    indexable: listeIndexable(total, page),
    realisations,
    metiersPresents,
  }
}
