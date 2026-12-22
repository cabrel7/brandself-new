// Explorer v1 : URLs d'Explorer pour le sitemap. Une page de catégorie ou de lieu n'est référencée que si elle porte au moins
// EXPLORER_SEUIL_INDEXATION vitrines visibles (même seuil que `indexable`, mêmes compteurs) ; `lastmod` = dernière modification des vitrines comptées.
import { and, eq } from 'drizzle-orm'
import { EXPLORER_CHEMIN, EXPLORER_CHEMIN_PROFESSIONNELS, EXPLORER_CHEMIN_SERVICES, EXPLORER_SEUIL_INDEXATION, cheminCategorie, cheminLieu } from '../../../shared/explorer'
import type { SitemapUrlDTO } from '../../../shared/dto/media'
import { explorerCategories, explorerVilles, pays } from '../../../shared/db/schema'
import { db } from '../../utils/db'
import { statistiquesServices } from './catalogue'
import { compteurDe, lireCompteurs } from './compteurs'
import { explorerPublic } from './ferme'

function url(loc: string, compteur: { nombre: number, maj: string | null }): SitemapUrlDTO | null {
  if (compteur.nombre < EXPLORER_SEUIL_INDEXATION || compteur.maj === null) return null
  return { loc, lastmod: compteur.maj }
}

export async function listerUrlsSitemapExplorer(now: Date): Promise<SitemapUrlDTO[]> {
  if (!explorerPublic()) return []
  const [compteurs, categories, paysOuverts, villes, servicesStats] = await Promise.all([
    lireCompteurs(now),
    db.select({ id: explorerCategories.id, slug: explorerCategories.slug })
      .from(explorerCategories).where(eq(explorerCategories.actif, true))
      .orderBy(explorerCategories.niveau, explorerCategories.ordre, explorerCategories.slug),
    db.select({ code: pays.code }).from(pays).where(eq(pays.explorerOuvert, true)).orderBy(pays.code),
    db.select({ id: explorerVilles.id, paysCode: explorerVilles.paysCode, slug: explorerVilles.slug })
      .from(explorerVilles).where(and(eq(explorerVilles.actif, true))).orderBy(explorerVilles.paysCode, explorerVilles.slug),
    statistiquesServices(now),
  ])
  const ouverts = new Set(paysOuverts.map((p) => p.code))
  const urls: Array<SitemapUrlDTO | null> = []
  // L'accueil n'a de date réelle qu'une fois une vitrine visible : sans elle il n'est pas annoncé.
  if (compteurs.total.nombre > 0 && compteurs.total.maj !== null) urls.push({ loc: EXPLORER_CHEMIN, lastmod: compteurs.total.maj })
  // Annuaire des professionnels et liste des services (sans filtre) : même seuil d'indexation que les autres listes.
  urls.push(url(EXPLORER_CHEMIN_PROFESSIONNELS, compteurs.total))
  urls.push(url(EXPLORER_CHEMIN_SERVICES, servicesStats))
  for (const c of categories) urls.push(url(cheminCategorie(c.slug), compteurDe(compteurs.categories, c.id)))
  for (const p of paysOuverts) urls.push(url(cheminLieu(p.code), compteurDe(compteurs.pays, p.code)))
  for (const v of villes) if (ouverts.has(v.paysCode)) urls.push(url(cheminLieu(v.paysCode, v.slug), compteurDe(compteurs.villes, v.id)))
  return urls.filter((u): u is SitemapUrlDTO => u !== null)
}
