// Explorer v5 : fiche d'un professionnel = carte + au plus FICHE_REALISATIONS_MAX réalisations et FICHE_SERVICES_MAX services. Les réalisations et les
// services de TOUTES les vitrines d'une page sont chargés en deux requêtes groupées (fenêtre `row_number()` par vitrine) : jamais une requête par vitrine.
// Seuls les contenus actifs entrent (une réalisation sans image n'est pas montrée). Les appelants ne passent que des vitrines déjà visibles.
import { and, eq, getTableColumns, inArray, isNotNull, lte, or, sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import { FICHE_REALISATIONS_MAX, FICHE_SERVICES_MAX } from '../../../shared/dto/explorer'
import type { CarteResultatExplorerDTO, ElementFilDTO, FicheProfessionnelExplorerDTO } from '../../../shared/dto/explorer'
import { medias, realisations, services, vitrines } from '../../../shared/db/schema'
import { toCarteVitrineResource, toFicheProfessionnelResource, toMiniRealisationResource, toServiceCorrespondantResource } from '../../resources/explorer'
import type { LigneCarteExplorer, LigneMiniRealisationExplorer, LigneMiniServiceExplorer } from '../../resources/explorer'
import { db } from '../../utils/db'
import { sqlArbreDomaines } from './filtres'
import { sqlReprendMot, sqlMots } from './pertinence'
import { sqlPrixEnFrancs } from './prix'

/** Ligne d'une carte avec l'identifiant de sa vitrine (`colonnesFiche`). */
export interface LigneFicheExplorer extends LigneCarteExplorer { id: string }

async function realisationsParVitrine(ids: string[], maximum: number): Promise<Map<string, LigneMiniRealisationExplorer[]>> {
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
    .where(lte(classees.rang, maximum))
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

/** Domaine (niveau 1) du métier de chaque vitrine ; absente de la table = métier non rattaché. */
async function domainesParVitrine(ids: string[]): Promise<Map<string, ElementFilDTO>> {
  const { rows } = await db.execute<{ id: string, slug: string, libelle: string }>(sql`
    SELECT ${vitrines.id} AS id, d.slug, d.libelle FROM ${vitrines} JOIN (${sqlArbreDomaines}) AS d ON d.categorie_id = ${vitrines.explorerMetierId}
    WHERE ${inArray(vitrines.id, ids)}`)
  return new Map(rows.map(({ id, slug, libelle }) => [id, { slug, libelle }]))
}

/** Fiches des vitrines données, dans le même ordre. Trois requêtes au total, quel que soit leur nombre. */
export async function chargerFiches(lignes: LigneFicheExplorer[]): Promise<FicheProfessionnelExplorerDTO[]> {
  if (lignes.length === 0) return []
  const ids = lignes.map((l) => l.id)
  const [reals, servs, domaines] = await Promise.all([realisationsParVitrine(ids, FICHE_REALISATIONS_MAX), servicesParVitrine(ids), domainesParVitrine(ids)])
  return lignes.map((l) => toFicheProfessionnelResource(l, reals.get(l.id) ?? [], servs.get(l.id) ?? [], domaines.get(l.id) ?? null))
}

/** De quoi choisir le service montré sur une carte de résultat. */
export interface LienRecherche {
  /** Mots cherchés, normalisés ; vide si seul un lieu est cherché. */
  mots: string[]
  /** Vitrines (condition sur `vitrines`) dont c'est le métier : tous leurs services répondent à la recherche. */
  duMetier: SQL | undefined
}

/**
 * Le service à montrer pour chaque vitrine, seulement s'il répond à la recherche : son titre reprend un mot cherché, ou la vitrine exerce le métier cherché.
 * D'abord celui qui reprend le plus de mots, puis celui dont le titre COMMENCE par l'un d'eux (« Site d'une page » avant « Accélération d'un site ») ; à
 * égalité celui mis en avant, puis le moins cher (les prix comparables, en francs, avant les autres devises), puis gratuit, puis sur devis.
 */
async function serviceCorrespondantParVitrine(ids: string[], { mots, duMetier }: LienRecherche) {
  const titre = sqlMots(sql`${services.titre}`)
  const reprises = mots.map((mot) => sqlReprendMot(titre, mot))
  const premierMot = sql`split_part(${titre}, ' ', 1)`
  const lie = or(...reprises, duMetier)
  if (lie === undefined) return []
  const parReprises = reprises.length === 0
    ? []
    : [sql`(${sql.join(reprises.map((reprise) => sql`${reprise}::int`), sql` + `)}) DESC`, sql`(${or(...mots.map((mot) => sqlReprendMot(premierMot, mot)))}) DESC`]
  const prix = sql`CASE WHEN ${sqlPrixEnFrancs()} THEN 0 WHEN ${services.tarif} = 'payant' THEN 1 WHEN ${services.tarif} = 'gratuit' THEN 2 ELSE 3 END`
  return db
    .selectDistinctOn([services.vitrineId], {
      vitrineId: services.vitrineId, titre: services.titre, tarif: services.tarif, prixMontant: services.prixMontant, prixDevise: services.prixDevise, dureeMin: services.dureeMin,
    })
    .from(services)
    .innerJoin(vitrines, eq(vitrines.id, services.vitrineId))
    .where(and(inArray(services.vitrineId, ids), eq(services.actif, true), lie))
    .orderBy(services.vitrineId, ...parReprises, sql`${services.enVedette} DESC`, prix, services.prixMontant, services.ordre, services.id)
}

/** Cartes d'une recherche, dans le même ordre, avec le service qui répond à la recherche et une image de réalisation. Deux requêtes au total. */
export async function chargerCartesResultat(lignes: LigneFicheExplorer[], lien: LienRecherche): Promise<CarteResultatExplorerDTO[]> {
  if (lignes.length === 0) return []
  const ids = lignes.map((l) => l.id)
  const [reals, servs] = await Promise.all([realisationsParVitrine(ids, 1), serviceCorrespondantParVitrine(ids, lien)])
  const parVitrine = new Map(servs.map((s) => [s.vitrineId, s]))
  return lignes.map((ligne) => {
    const service = parVitrine.get(ligne.id)
    const realisation = reals.get(ligne.id)?.[0]
    return {
      ...toCarteVitrineResource(ligne),
      ...(service === undefined ? {} : { serviceCorrespondant: toServiceCorrespondantResource(service) }),
      ...(realisation === undefined ? {} : { realisationVignette: toMiniRealisationResource(realisation) }),
    }
  })
}
