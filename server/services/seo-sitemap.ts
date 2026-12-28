// S12 (#150) : génération du sitemap des vitrines publiées, paginé par lots.
// Une URL par vitrine publiée + ses éléments visibles (services, réalisations) selon le plan effectif.
// Toutes les requêtes sont groupées (≤ 4 par lot) pour respecter le budget de performance.
// Lot 7 (audit SEO) : plus de plafond silencieux. Les vitrines sont lues par lots de SITEMAP_LOT_VITRINES jusqu'à
// épuisement ; @nuxtjs/sitemap découpe ensuite la liste d'URLs en cartes `vitrines-0.xml`, `vitrines-1.xml`…
// (`chunks: SITEMAP_URLS_PAR_CARTE`). Seul garde-fou : SITEMAP_VITRINES_MAX, journalisé s'il est atteint.
import { and, asc, desc, eq, inArray, notLike } from 'drizzle-orm'
import { abonnements, realisations, services, users, vitrines } from '../../shared/db/schema'
import { PREFIXE_USERNAME_DEMO } from '../../shared/demo'
import { db } from '../utils/db'
import { lireGraceJours, resoudrePlanEffectif } from './plans'
import { sqlVitrinePublique } from './visibilite'
import { assurerInstantane, lirePlanConfig } from './configuration/lecture'
import type { ConfigPlan } from '../config/plans'
import type { PlanId } from '../../shared/plans'
import { SITEMAP_LOT_VITRINES } from '../../shared/seo'
import type { SitemapUrlDTO } from '../../shared/dto/media'

/** Garde-fou mémoire (la liste d'URLs est construite en mémoire) : au-delà, la génération s'arrête et le journal le dit. */
export const SITEMAP_VITRINES_MAX = 100_000

export interface VitrineSitemap {
  id: string
  userId: string
  username: string
  modifieLe: Date
  plan: PlanId
  config: ConfigPlan
}

/** Vitrines visibles du public (publiées, non bloquées, titulaire non suspendu), triées par date de modification décroissante.
 * Les abonnements sont récupérés en une seule requête (pas une par vitrine). */
async function listerVitrinesPubliees(now: Date, limite: number, decalage: number): Promise<VitrineSitemap[]> {
  const lignes = await db
    .select({
      id: vitrines.id,
      userId: vitrines.userId,
      username: vitrines.username,
      modifieLe: vitrines.updatedAt,
    })
    .from(vitrines)
    // Les vitrines de démonstration (préfixe `demo-`) sont en noindex : jamais annoncées au sitemap.
    .where(and(sqlVitrinePublique(), notLike(vitrines.username, `${PREFIXE_USERNAME_DEMO}%`)))
    // `id` départage les dates égales : sans cela, la pagination par décalage pourrait répéter ou sauter une vitrine.
    .orderBy(desc(vitrines.updatedAt), asc(vitrines.id))
    .limit(limite)
    .offset(decalage)

  if (lignes.length === 0) return []

  // Tous les abonnements en une seule requête, indexés par userId.
  const userIds = [...new Set(lignes.map((l) => l.userId))]
  const abos = await db
    .select({ userId: abonnements.userId, plan: abonnements.plan, expireLe: abonnements.expireLe, origine: abonnements.origine, fuseau: users.fuseau })
    .from(abonnements)
    .innerJoin(users, eq(users.id, abonnements.userId))
    .where(inArray(abonnements.userId, userIds))
  const abosParUser = new Map(abos.map((a) => [a.userId, a]))
  // R2 : durée de grâce lue du réglage `abonnement.grace_jours` (une lecture par lot), fuseau de l'abonné.
  const graceJours = await lireGraceJours()

  // A5 : limites lues sur la version active du plan (cache de 5 s).
  await assurerInstantane()
  const resultats: VitrineSitemap[] = []
  for (const ligne of lignes) {
    const abo = abosParUser.get(ligne.userId)
    const effectif = abo
      ? resoudrePlanEffectif({ plan: abo.plan, expireLe: abo.expireLe, origine: abo.origine }, now, abo.fuseau, graceJours)
      : resoudrePlanEffectif(null, now)
    const config = lirePlanConfig(effectif.plan)
    resultats.push({
      id: ligne.id,
      userId: ligne.userId,
      username: ligne.username,
      modifieLe: ligne.modifieLe,
      plan: effectif.plan,
      config,
    })
  }
  return resultats
}

/** URLs de sitemap pour une vitrine : elle-même, ses listes et ses éléments visibles. */
function urlsVitrine(
  v: VitrineSitemap,
  servicesVisibles: { slug: string, updatedAt: Date }[],
  realisationsVisibles: { slug: string, updatedAt: Date }[],
): SitemapUrlDTO[] {
  const urls: SitemapUrlDTO[] = []
  const vitrineLastmod = v.modifieLe.toISOString()
  urls.push({ loc: `/${v.username}`, lastmod: vitrineLastmod })
  if (servicesVisibles.length > 0) {
    urls.push({ loc: `/${v.username}/services`, lastmod: vitrineLastmod })
    for (const s of servicesVisibles) {
      const lastmod = new Date(Math.max(s.updatedAt.getTime(), v.modifieLe.getTime())).toISOString()
      urls.push({ loc: `/${v.username}/services/${s.slug}`, lastmod })
    }
  }
  if (realisationsVisibles.length > 0) {
    urls.push({ loc: `/${v.username}/realisations`, lastmod: vitrineLastmod })
    for (const r of realisationsVisibles) {
      const lastmod = new Date(Math.max(r.updatedAt.getTime(), v.modifieLe.getTime())).toISOString()
      urls.push({ loc: `/${v.username}/realisations/${r.slug}`, lastmod })
    }
  }
  return urls
}

/** URLs d'un lot de vitrines (2 requêtes groupées pour les services et les réalisations du lot). */
async function urlsDuLot(vitrinesSitemap: VitrineSitemap[]): Promise<SitemapUrlDTO[]> {
  const urls: SitemapUrlDTO[] = []

  // Tous les services et réalisations actifs des vitrines du lot en 2 requêtes groupées.
  const vitrineIds = vitrinesSitemap.map((v) => v.id)
  const tousServices = await db
    .select({ slug: services.slug, updatedAt: services.updatedAt, vitrineId: services.vitrineId })
    .from(services)
    .where(and(
      inArray(services.vitrineId, vitrineIds),
      eq(services.actif, true),
    ))

  const tousRealisations = await db
    .select({ slug: realisations.slug, updatedAt: realisations.updatedAt, vitrineId: realisations.vitrineId })
    .from(realisations)
    .where(and(
      inArray(realisations.vitrineId, vitrineIds),
      eq(realisations.actif, true),
    ))

  // Index par vitrineId.
  const servicesParVitrine = new Map<string, typeof tousServices>()
  const realisationsParVitrine = new Map<string, typeof tousRealisations>()
  for (const s of tousServices) {
    const liste = servicesParVitrine.get(s.vitrineId) ?? []
    liste.push(s)
    servicesParVitrine.set(s.vitrineId, liste)
  }
  for (const r of tousRealisations) {
    const liste = realisationsParVitrine.get(r.vitrineId) ?? []
    liste.push(r)
    realisationsParVitrine.set(r.vitrineId, liste)
  }

  for (const v of vitrinesSitemap) {
    const servicesVitrine = servicesParVitrine.get(v.id) ?? []
    const realisationsVitrine = realisationsParVitrine.get(v.id) ?? []

    // Appliquer la limite du plan (row_number par vitrine) en mémoire.
    const limiteServices = v.config.services ?? null
    const servicesFiltres = limiteServices === null
      ? servicesVitrine
      : servicesVitrine
          .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime() || a.slug.localeCompare(b.slug))
          .slice(0, limiteServices)

    const limiteRealisations = v.config.realisations ?? null
    const realisationsFiltres = limiteRealisations === null
      ? realisationsVitrine
      : realisationsVitrine
          .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime() || a.slug.localeCompare(b.slug))
          .slice(0, limiteRealisations)

    for (const url of urlsVitrine(v, servicesFiltres, realisationsFiltres)) urls.push(url)
  }

  return urls
}

/** Sitemap des vitrines publiées, toutes lues par lots. `now` injectable pour les tests. */
export async function listerUrlsSitemap(now: Date = new Date()): Promise<SitemapUrlDTO[]> {
  const urls: SitemapUrlDTO[] = []
  let lues = 0
  while (lues < SITEMAP_VITRINES_MAX) {
    const lot = await listerVitrinesPubliees(now, Math.min(SITEMAP_LOT_VITRINES, SITEMAP_VITRINES_MAX - lues), lues)
    if (lot.length === 0) break
    for (const url of await urlsDuLot(lot)) urls.push(url)
    lues += lot.length
    if (lot.length < SITEMAP_LOT_VITRINES) break
  }
  if (lues >= SITEMAP_VITRINES_MAX) {
    console.error(`[sitemap] SITEMAP_VITRINES_MAX atteint (${SITEMAP_VITRINES_MAX}) : des vitrines peuvent manquer (SITEMAP_PLAFOND_ATTEINT)`)
  }
  return urls
}
