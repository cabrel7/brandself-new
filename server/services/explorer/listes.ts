// Explorer v1 : listes publiques (accueil, catégorie avec son sous-arbre, pays, ville). Chaque lecture passe par `sqlVitrineExplorable`.
// Ordre : rotation équitable du jour (md5(id || jour)) puis id ; AUCUN classement payant ni critère de plan. Les nombres des enfants viennent des compteurs
// en cache (120 s) ; le total d'une page et son indexabilité sont comptés sur la requête même, pour que la réponse reste cohérente avec ses vitrines.
import { and, eq, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import {
  EXPLORER_NOUVEAUTES,
  EXPLORER_PAR_PAGE,
  listeIndexable,
  pagesExplorer,
} from '../../../shared/explorer'
import type { AccueilExplorerDTO, CarteVitrineDTO, ElementFilDTO, EnfantExplorerDTO, LieuExplorerDTO, PageListeDTO } from '../../../shared/dto/explorer'
import { explorerCategories, explorerVilles, medias, pays, vitrines } from '../../../shared/db/schema'
import { NotFoundError } from '../../exceptions/http'
import { toCarteVitrineResource } from '../../resources/explorer'
import { db } from '../../utils/db'
import { EXPLORER_SERVICES_ACCUEIL } from '../../../shared/explorer-besoins'
import { lireALaUne } from './a-la-une'
import { lireEditorial } from './besoins'
import { listerRealisationsAccueil, listerServicesRecents } from './catalogue'
import { colonnesCarte } from './colonnes'
import { compteurDe, lireCompteurs } from './compteurs'
import type { Compteurs } from './compteurs'
import { sqlVitrineExplorable } from './visibilite'

const NIVEAU_DOMAINE = 1

/** Jour de la rotation (UTC) : deux appels le même jour rendent le même ordre, qui change le lendemain. */
export function jourRotation(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export interface CartesPage { cartes: CarteVitrineDTO[], total: number }

/** Une page de cartes (et le total) des vitrines visibles qui vérifient `filtre`. Ordre : rotation du jour, puis id. */
export async function listerCartes(filtre: SQL | undefined, page: number, now: Date, ordre: 'rotation' | 'nouveautes' = 'rotation', parPage: number = EXPLORER_PAR_PAGE): Promise<CartesPage> {
  const where = and(sqlVitrineExplorable(now), filtre)
  const [comptage] = await db.select({ total: sql<number>`count(*)::int` }).from(vitrines).where(where)
  const lignes = await db
    .select(colonnesCarte)
    .from(vitrines)
    .innerJoin(medias, eq(medias.id, vitrines.photoMediaId))
    .where(where)
    .orderBy(...(ordre === 'rotation'
      ? [sql`md5(${vitrines.id} || ${jourRotation(now)})`, vitrines.id]
      : [sql`${vitrines.explorerOuvertLe} DESC`, vitrines.id]))
    .limit(parPage)
    .offset((page - 1) * parPage)
  return { cartes: lignes.map(toCarteVitrineResource), total: comptage?.total ?? 0 }
}

/** Sous-arbre d'une catégorie (elle-même comprise) : CTE récursive, paramétrée. */
export function sqlDansSousArbre(categorieId: string): SQL {
  return sql`${vitrines.explorerMetierId} IN (
    WITH RECURSIVE sous AS (
      SELECT id FROM explorer_categories WHERE id = ${categorieId}
      UNION ALL
      SELECT c.id FROM explorer_categories c JOIN sous ON c.parent_id = sous.id
    ) SELECT id FROM sous)`
}

export function sqlDansPays(code: string): SQL {
  return sql`upper(btrim(${vitrines.pays})) = ${code.toUpperCase()}`
}

/** Enfants COMPLETS (0 vitrine compris) : `nombre` reste exact, l'interface décide d'afficher ou non le compteur. */
function enfants<T extends { id: string, slug: string, libelle: string }>(lignes: T[], nombre: (ligne: T) => number): EnfantExplorerDTO[] {
  return lignes.map((l) => ({ slug: l.slug, libelle: l.libelle, nombre: nombre(l) }))
}

// ─── Accueil ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Tous les pays ouverts puis toutes leurs villes actives (0 vitrine compris), les plus fournis d'abord, puis par ordre alphabétique. */
function lieuxDe(compteurs: Compteurs, paysOuverts: Array<{ code: string, libelle: string }>, villes: Array<{ id: string, paysCode: string, slug: string, libelle: string }>): LieuExplorerDTO[] {
  const ouverts = new Set(paysOuverts.map((p) => p.code))
  const parPays: LieuExplorerDTO[] = paysOuverts
    .map((p) => ({ pays: p.code, ville: null, slug: p.code.toLowerCase(), libelle: p.libelle, nombre: compteurDe(compteurs.pays, p.code).nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.libelle.localeCompare(b.libelle, 'fr'))
  const parVille: LieuExplorerDTO[] = villes
    .filter((v) => ouverts.has(v.paysCode))
    .map((v) => ({ pays: v.paysCode, ville: v.slug, slug: v.slug, libelle: v.libelle, nombre: compteurDe(compteurs.villes, v.id).nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.libelle.localeCompare(b.libelle, 'fr'))
  return [...parPays, ...parVille]
}

/** Accueil : tous les domaines actifs et tous les lieux ouverts (0 vitrine compris), nouveautés, réalisations, besoins, « À la une », services récents et sélections. */
export async function lireAccueil(now: Date): Promise<AccueilExplorerDTO> {
  const compteursPrets = lireCompteurs(now)
  const [compteurs, domaines, paysOuverts, villes, nouveautes, realisations, uneEtVoisines, servicesRecents, editorial] = await Promise.all([
    compteursPrets,
    db.select({ id: explorerCategories.id, slug: explorerCategories.slug, libelle: explorerCategories.libelle })
      .from(explorerCategories)
      .where(and(eq(explorerCategories.niveau, NIVEAU_DOMAINE), eq(explorerCategories.actif, true)))
      .orderBy(explorerCategories.ordre, explorerCategories.libelle),
    db.select({ code: pays.code, libelle: pays.libelle }).from(pays).where(eq(pays.explorerOuvert, true)),
    db.select({ id: explorerVilles.id, paysCode: explorerVilles.paysCode, slug: explorerVilles.slug, libelle: explorerVilles.libelle })
      .from(explorerVilles).where(eq(explorerVilles.actif, true)),
    listerCartes(undefined, 1, now, 'nouveautes', EXPLORER_NOUVEAUTES),
    listerRealisationsAccueil(now),
    lireALaUne(now, jourRotation(now)),
    listerServicesRecents(now, EXPLORER_SERVICES_ACCUEIL),
    compteursPrets.then(lireEditorial),
  ])
  return {
    domaines: enfants(domaines, (d) => compteurDe(compteurs.categories, d.id).nombre),
    lieux: lieuxDe(compteurs, paysOuverts, villes),
    nouveautes: nouveautes.cartes,
    realisations,
    besoins: editorial.besoins,
    aLaUne: uneEtVoisines.aLaUne,
    voisines: uneEtVoisines.voisines,
    services: servicesRecents,
    selections: editorial.selections,
  }
}

// ─── Catégorie ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Page d'une catégorie (domaine, catégorie ou métier) : ses vitrines (sous-arbre), tous ses enfants actifs, son fil. Sans vitrine : 200 et liste vide. 404 si inconnue ou inactive, ou au-delà de la dernière page. */
export async function lireCategorie(slug: string, page: number, now: Date): Promise<PageListeDTO> {
  const [categorie] = await db.select().from(explorerCategories).where(and(eq(explorerCategories.slug, slug), eq(explorerCategories.actif, true))).limit(1)
  if (!categorie) throw new NotFoundError('CATEGORIE_INTROUVABLE')
  const [{ cartes, total }, compteurs, toutes] = await Promise.all([
    listerCartes(sqlDansSousArbre(categorie.id), page, now),
    lireCompteurs(now),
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
  const [{ cartes, total }, compteurs, villes] = await Promise.all([
    listerCartes(sqlDansPays(lieu.code), page, now),
    lireCompteurs(now),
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
  }
}

/** Page d'une ville d'un pays ouvert. Sans vitrine : 200 et liste vide. 404 si la ville n'appartient pas à ce pays ou est inactive, ou au-delà de la dernière page. */
export async function lireLieuVille(code: string, slug: string, page: number, now: Date): Promise<PageListeDTO> {
  const lieu = await lirePaysOuvert(code)
  const [ville] = await db.select().from(explorerVilles).where(and(eq(explorerVilles.paysCode, lieu.code), eq(explorerVilles.slug, slug), eq(explorerVilles.actif, true))).limit(1)
  if (!ville) throw new NotFoundError('LIEU_INTROUVABLE')
  const { cartes, total } = await listerCartes(and(sqlDansPays(lieu.code), eq(vitrines.explorerVilleId, ville.id)), page, now)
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
  }
}
