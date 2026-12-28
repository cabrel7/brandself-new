// Explorer v1 : URLs d'Explorer pour le sitemap. Une page de catégorie ou de lieu n'est référencée que si elle porte au moins
// EXPLORER_SEUIL_INDEXATION vitrines visibles (même seuil que `indexable`, mêmes compteurs) ; `lastmod` = dernière modification des vitrines comptées.
import { and, eq, isNotNull, sql } from 'drizzle-orm'
import {
  EXPLORER_CHEMIN, EXPLORER_CHEMIN_PROFESSIONNELS, EXPLORER_CHEMIN_REALISATIONS, EXPLORER_CHEMIN_SERVICES, EXPLORER_SEUIL_INDEXATION, cheminCategorie, cheminLieu,
} from '../../../shared/explorer'
import type { SitemapUrlDTO } from '../../../shared/dto/media'
import { explorerCategories, explorerVilles, pays, realisations, vitrines } from '../../../shared/db/schema'
import { db } from '../../utils/db'
import { statistiquesServices } from './catalogue'
import { compteurDe, lireCompteurs } from './compteurs'
import { explorerContientDemo } from './demo'
import { explorerPublic } from './ferme'
import { sqlVitrineExplorable } from './visibilite'

const NIVEAU_DOMAINE = 1
/** Page « Tous les domaines » (app/pages/explorer/categories/index.vue). */
const CHEMIN_DOMAINES = `${EXPLORER_CHEMIN}/categories`

interface Compteur { nombre: number, maj: string | null }

function url(loc: string, compteur: Compteur): SitemapUrlDTO | null {
  if (compteur.nombre < EXPLORER_SEUIL_INDEXATION || compteur.maj === null) return null
  return { loc, lastmod: compteur.maj }
}

/** Réalisations montrées sur la page Réalisations : actives, avec image, de vitrines visibles. */
async function statistiquesRealisations(now: Date): Promise<Compteur> {
  const [ligne] = await db
    .select({ nombre: sql<number>`count(*)::int`, maj: sql<Date | null>`max(${realisations.updatedAt})` })
    .from(realisations)
    .innerJoin(vitrines, eq(vitrines.id, realisations.vitrineId))
    .where(and(eq(realisations.actif, true), isNotNull(realisations.imageMediaId), sqlVitrineExplorable(now)))
  return { nombre: ligne?.nombre ?? 0, maj: ligne?.maj == null ? null : new Date(ligne.maj).toISOString() }
}

/** Vitrines rattachées à un domaine, tous domaines réunis (le nombre qui décide de l'indexation de la page « Tous les domaines »). */
function reunir(compteurs: Compteur[]): Compteur {
  return {
    nombre: compteurs.reduce((somme, { nombre }) => somme + nombre, 0),
    maj: compteurs.reduce<string | null>((derniere, { maj }) => (maj !== null && (derniere === null || maj > derniere) ? maj : derniere), null),
  }
}

export async function listerUrlsSitemapExplorer(now: Date): Promise<SitemapUrlDTO[]> {
  if (!explorerPublic()) return []
  // Une vitrine de démonstration existe : les pages d'Explorer sont en noindex (middleware explorer-demo-noindex), donc hors sitemap.
  if (await explorerContientDemo()) return []
  const [compteurs, categories, paysOuverts, villes, servicesStats, realisationsStats] = await Promise.all([
    lireCompteurs(now),
    db.select({ id: explorerCategories.id, slug: explorerCategories.slug, niveau: explorerCategories.niveau })
      .from(explorerCategories).where(eq(explorerCategories.actif, true))
      .orderBy(explorerCategories.niveau, explorerCategories.ordre, explorerCategories.slug),
    db.select({ code: pays.code }).from(pays).where(eq(pays.explorerOuvert, true)).orderBy(pays.code),
    db.select({ id: explorerVilles.id, paysCode: explorerVilles.paysCode, slug: explorerVilles.slug })
      .from(explorerVilles).where(and(eq(explorerVilles.actif, true))).orderBy(explorerVilles.paysCode, explorerVilles.slug),
    statistiquesServices(now),
    statistiquesRealisations(now),
  ])
  const ouverts = new Set(paysOuverts.map((p) => p.code))
  const urls: Array<SitemapUrlDTO | null> = []
  // L'accueil n'a de date réelle qu'une fois une vitrine visible : sans elle il n'est pas annoncé.
  if (compteurs.total.nombre > 0 && compteurs.total.maj !== null) urls.push({ loc: EXPLORER_CHEMIN, lastmod: compteurs.total.maj })
  // Annuaire des professionnels et liste des services (sans filtre) : même seuil d'indexation que les autres listes.
  urls.push(url(EXPLORER_CHEMIN_PROFESSIONNELS, compteurs.total))
  urls.push(url(EXPLORER_CHEMIN_SERVICES, servicesStats))
  urls.push(url(EXPLORER_CHEMIN_REALISATIONS, realisationsStats))
  urls.push(url(CHEMIN_DOMAINES, reunir(categories.filter((c) => c.niveau === NIVEAU_DOMAINE).map((c) => compteurDe(compteurs.categories, c.id)))))
  for (const c of categories) urls.push(url(cheminCategorie(c.slug), compteurDe(compteurs.categories, c.id)))
  for (const p of paysOuverts) urls.push(url(cheminLieu(p.code), compteurDe(compteurs.pays, p.code)))
  for (const v of villes) if (ouverts.has(v.paysCode)) urls.push(url(cheminLieu(v.paysCode, v.slug), compteurDe(compteurs.villes, v.id)))
  return urls.filter((u): u is SitemapUrlDTO => u !== null)
}
