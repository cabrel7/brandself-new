// Explorer v5 : vitrines FICTIVES de démonstration, pour voir le hub rempli en dev/local. À VIDER avant le lancement (`pnpm db:seed:explorer:vider`).
//   pnpm db:seed:explorer          crée (ou complète) les vitrines ; rejouable sans doublon
//   pnpm db:seed:explorer:vider    supprime exactement ce que le seed a créé (comptes `seed-demo-…`, e-mails `…@demo.jesuis.invalid`) et rien d'autre
// Garde-fous : refus si NODE_ENV=production, si la base n'est pas locale (hôte), ou si elle contient un compte à adresse réelle
// (une base de production derrière un tunnel ou sans NODE_ENV), sauf `--je-sais-ce-que-je-fais-en-production`.
// La France (FR) : la migration 0039 ne l'ouvre pas et n'a aucune ville française. Le seed ouvre donc le pays s'il est fermé (décision du
// propriétaire, déjà appliquée en production) et ajoute des villes de démonstration (`seed-demo-ville-…`), retirées au vidage ; le pays reste ouvert.
// Les images passent par le service médias (sharp : WebP, 3 variantes, EXIF retiré), comme toute image de l'application.
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { and, eq, inArray, like, notExists, sql } from 'drizzle-orm'
import { DEVISE_DECIMALES } from '../../shared/devises'
import { env } from '../../shared/env'
import { db } from '../utils/db'
import { redis } from '../utils/redis'
import { deleteAllUserMediaFiles, uploadMedia } from '../services/medias'
import { invaliderCompteursExplorer } from '../services/explorer/compteurs'
import { explorerCategories, explorerVilles, medias, pays, realisations, services, users, vitrines } from '../../shared/db/schema'
import { DEVISES_DEMO, FUSEAUX_DEMO, PAYS_A_OUVRIR_DEMO, PROFESSIONNELS_DEMO, VILLES_DEMO } from './seed-explorer-demo-donnees'
import type { DeviseDemo, ProfessionnelDemo } from './seed-explorer-demo-donnees'

export const OPTION_PRODUCTION = '--je-sais-ce-que-je-fais-en-production'
export const OPTION_VIDER = '--vider'
/** Préfixe des identifiants de compte, de vitrine, de service et de réalisation créés ici. */
export const PREFIXE_ID_DEMO = 'seed-demo-'
/** Préfixe des villes ajoutées ici (pays sans ville de référence). */
export const PREFIXE_ID_VILLE_DEMO = `${PREFIXE_ID_DEMO}ville-`
/** Préfixe des noms de vitrine. */
export const PREFIXE_USERNAME_DEMO = 'demo-'
/** Domaine réservé (RFC 2606) : aucune adresse de démonstration n'est joignable. */
export const DOMAINE_EMAIL_DEMO = 'demo.jesuis.invalid'
/**
 * Hôtes de base considérés comme locaux. Le nom `postgres` (service de docker compose) n'en fait PAS partie : c'est aussi
 * l'hôte de la production, qui tourne dans le même réseau Docker.
 */
const HOTES_LOCAUX: readonly string[] = ['localhost', '127.0.0.1', '::1']
/** Terminaisons d'adresse réservées (RFC 2606 / 6761) : un compte qui n'en porte aucune est un compte réel. */
const SUFFIXES_EMAIL_FICTIFS: readonly string[] = ['.test', '.invalid', '.example', '.localhost']
const DOSSIER_IMAGES = fileURLToPath(new URL('./seed-images/', import.meta.url))
const PALETTES = ['terracotta', 'sauge', 'indigo', 'ocre', 'bordeaux'] as const
const MODE_PAIEMENT_DEMO = 'sur_place'
const DUREE_SERVICE_MIN = 60
/** Professionnels créés en même temps : l'encodage des images (3 variantes chacune) domine la durée du seed. */
const LOT_CREATION = 5
/** Clé Redis du compteur d'envoi d'images d'un compte (`uploadMedia` → `enforceLimit`). */
const CLE_LIMITE_ENVOI = 'limite:media-upload:'
const MS_PAR_JOUR = 86_400_000
const MS_PAR_HEURE = 3_600_000
/** La vitrine est publiée depuis ce nombre de jours ; la i-ème est ouverte à Explorer depuis i jours (nouveautés étalées). */
const JOURS_PUBLICATION = 30

export interface Compte { utilisateurs: number, vitrines: number, services: number, realisations: number, medias: number }

const AUCUN: Compte = { utilisateurs: 0, vitrines: 0, services: 0, realisations: 0, medias: 0 }

export interface EntreeGardeFou { nodeEnv: string, databaseUrl: string, argv: readonly string[] }

function hoteDe(url: string): string {
  try {
    return new URL(url).hostname.replace(/^\[|\]$/g, '')
  } catch {
    return ''
  }
}

/** Lève une erreur si l'exécution n'est pas sûre : production, ou base distante (hôte inconnu ou illisible), sans l'option explicite. */
export function verifierGardeFou(entree: EntreeGardeFou): void {
  if (entree.argv.includes(OPTION_PRODUCTION)) return
  if (entree.nodeEnv === 'production') {
    throw new Error(`Refusé : NODE_ENV=production. Ces vitrines sont fictives (option ${OPTION_PRODUCTION} pour passer outre).`)
  }
  const hote = hoteDe(entree.databaseUrl)
  if (!HOTES_LOCAUX.includes(hote)) {
    throw new Error(`Refusé : la base n'est pas locale (hôte « ${hote || 'illisible'} »). Option ${OPTION_PRODUCTION} pour passer outre.`)
  }
}

/** Nombre de comptes dont l'adresse n'est pas fictive : > 0 ⇒ la base n'est pas une base de développement. */
export async function compterComptesReels(): Promise<number> {
  const conditions = SUFFIXES_EMAIL_FICTIFS.map((suffixe) => sql`${users.email} NOT LIKE ${`%${suffixe}`}`)
  const [ligne] = await db.select({ nombre: sql<number>`count(*)::int` }).from(users).where(and(...conditions))
  return ligne?.nombre ?? 0
}

/** Refuse de continuer si la base contient un compte réel (sans l'option explicite). Message sans identifiant ni adresse. */
export async function verifierBaseDeDeveloppement(argv: readonly string[]): Promise<void> {
  if (argv.includes(OPTION_PRODUCTION)) return
  const nombre = await compterComptesReels()
  if (nombre > 0) {
    throw new Error(`Refusé : ${nombre} compte(s) à adresse réelle dans cette base, ce n'est pas une base de développement (option ${OPTION_PRODUCTION} pour passer outre).`)
  }
}

function emailDe(id: string): string {
  return `${id}@${DOMAINE_EMAIL_DEMO}`
}

async function lireImage(nom: string): Promise<Buffer> {
  return readFile(`${DOSSIER_IMAGES}${nom}.webp`)
}

/** Média déjà présent (rejeu) ou téléversé par le service médias. Renvoie l'identifiant et si une ligne a été créée. */
async function assurerMedia(userId: string, existantId: string | null | undefined, image: string): Promise<{ id: string, cree: boolean }> {
  if (existantId != null) {
    const [ligne] = await db.select({ id: medias.id }).from(medias).where(and(eq(medias.id, existantId), eq(medias.userId, userId))).limit(1)
    if (ligne) return { id: ligne.id, cree: false }
  }
  return { id: (await uploadMedia(userId, await lireImage(image))).id, cree: true }
}

/** Ouvre à Explorer les pays de la démonstration qui ne le sont pas, et ajoute leurs villes si le référentiel ne les a pas. Rejouable. */
async function assurerLieux(): Promise<void> {
  await db.update(pays).set({ explorerOuvert: true, modifieLe: new Date() }).where(and(inArray(pays.code, [...PAYS_A_OUVRIR_DEMO]), eq(pays.explorerOuvert, false)))
  await db.insert(explorerVilles)
    .values(VILLES_DEMO.map((v) => ({ id: `${PREFIXE_ID_VILLE_DEMO}${v.pays.toLowerCase()}-${v.slug}`, paysCode: v.pays, slug: v.slug, libelle: v.libelle })))
    .onConflictDoNothing()
}

/** Retire les villes ajoutées par le seed, sauf celles qu'une vitrine restante utilise (une vraie vitrine garde son rattachement). */
async function retirerLieux(): Promise<void> {
  await db.delete(explorerVilles).where(and(
    like(explorerVilles.id, `${PREFIXE_ID_VILLE_DEMO}%`),
    notExists(db.select({ id: vitrines.id }).from(vitrines).where(eq(vitrines.explorerVilleId, explorerVilles.id))),
  ))
}

/**
 * Oublie les compteurs d'envoi d'images des SEULS comptes de démonstration supprimés (MEDIA_UPLOAD_LIMIT, par compte et par heure) : sans
 * cela, vider puis recréer plusieurs fois dans l'heure finirait en refus. Une panne de Redis est journalisée : les compteurs expirent seuls.
 */
async function oublierEnvois(userIds: readonly string[]): Promise<void> {
  try {
    await redis.del(...userIds.map((id) => `${CLE_LIMITE_ENVOI}${id}`))
  } catch (erreur) {
    console.error({ seed: 'compteurs d’envoi non oubliés', nom: erreur instanceof Error ? erreur.name : typeof erreur })
  }
}

async function rattachement(pro: ProfessionnelDemo): Promise<{ explorerMetierId: string | null, explorerVilleId: string | null }> {
  const [metier] = pro.metierSlug === null
    ? []
    : await db.select({ id: explorerCategories.id }).from(explorerCategories).where(and(eq(explorerCategories.slug, pro.metierSlug), eq(explorerCategories.niveau, 3))).limit(1)
  const [ville] = await db.select({ id: explorerVilles.id }).from(explorerVilles).where(and(eq(explorerVilles.paysCode, pro.pays), eq(explorerVilles.slug, pro.villeSlug))).limit(1)
  return { explorerMetierId: metier?.id ?? null, explorerVilleId: ville?.id ?? null }
}

async function creerProfessionnel(pro: ProfessionnelDemo, rang: number, maintenant: Date): Promise<Compte> {
  const compte = { ...AUCUN }
  const userId = `${PREFIXE_ID_DEMO}${pro.id}`
  const vitrineId = `${PREFIXE_ID_DEMO}vitrine-${pro.id}`
  const ouvertLe = new Date(maintenant.getTime() - (rang + 1) * MS_PAR_JOUR)
  const fuseau = FUSEAUX_DEMO[pro.pays]
  const devise = DEVISES_DEMO[pro.pays]

  const insere = await db.insert(users).values({
    id: userId, name: `${pro.prenom} ${pro.nom}`, email: emailDe(pro.id), emailVerified: true, nom: pro.nom, locale: 'fr', devise, fuseau,
  }).onConflictDoNothing().returning({ id: users.id })
  compte.utilisateurs += insere.length

  const [existante] = await db.select({ photoMediaId: vitrines.photoMediaId }).from(vitrines).where(eq(vitrines.id, vitrineId)).limit(1)
  const photo = await assurerMedia(userId, existante?.photoMediaId, pro.photo)
  if (photo.cree) compte.medias += 1
  const ligne = {
    userId,
    username: `${PREFIXE_USERNAME_DEMO}${pro.id}`,
    titre: pro.titre,
    prenom: pro.prenom,
    nom: pro.nom,
    metier: pro.metier,
    ville: pro.ville,
    pays: pro.pays,
    accroche: pro.accroche,
    bio: pro.accroche,
    photoMediaId: photo.id,
    palette: PALETTES[rang % PALETTES.length] ?? PALETTES[0],
    fuseau,
    publieeLe: new Date(maintenant.getTime() - JOURS_PUBLICATION * MS_PAR_JOUR),
    explorerOuvertLe: ouvertLe,
    explorerChoisiLe: ouvertLe,
    ...(await rattachement(pro)),
  }
  const [vitrine] = await db.insert(vitrines).values({ id: vitrineId, ...ligne }).onConflictDoUpdate({ target: vitrines.id, set: { ...ligne, updatedAt: new Date() } }).returning({ id: vitrines.id, cree: sql<boolean>`(xmax = 0)` })
  if (vitrine?.cree === true) compte.vitrines += 1

  for (const [i, s] of pro.services.entries()) {
    const id = `${PREFIXE_ID_DEMO}service-${pro.id}-${s.cle}`
    const [avant] = await db.select({ imageMediaId: services.imageMediaId }).from(services).where(eq(services.id, id)).limit(1)
    const image = await assurerMedia(userId, avant?.imageMediaId, s.image)
    if (image.cree) compte.medias += 1
    const payant = s.prix !== null && s.prix > 0
    const surDevis = s.prix === null
    const contenu = {
      vitrineId, slug: s.cle, titre: s.titre, description: s.description, imageMediaId: image.id,
      type: surDevis ? 'devis' : 'rdv', dureeMin: surDevis ? null : s.duree ?? DUREE_SERVICE_MIN,
      tarif: surDevis ? 'devis' : payant ? 'payant' : 'gratuit',
      prixMontant: payant ? prixMineur(s.prix, devise) : null, prixDevise: payant ? devise : null, paiementMode: payant ? MODE_PAIEMENT_DEMO : null,
      ordre: i, actif: true,
    }
    // Étalement des dates de création : le carrousel « récents » mêle les professionnels au lieu de suivre leur ordre d'insertion.
    const creeLe = new Date(maintenant.getTime() - (rang * pro.services.length + i + 1) * MS_PAR_HEURE)
    const [service] = await db.insert(services).values({ id, ...contenu, createdAt: creeLe, updatedAt: creeLe })
      .onConflictDoUpdate({ target: services.id, set: { ...contenu, updatedAt: new Date() } }).returning({ cree: sql<boolean>`(xmax = 0)` })
    if (service?.cree === true) compte.services += 1
  }

  for (const [i, r] of pro.realisations.entries()) {
    const id = `${PREFIXE_ID_DEMO}realisation-${pro.id}-${r.cle}`
    const [avant] = await db.select({ imageMediaId: realisations.imageMediaId }).from(realisations).where(eq(realisations.id, id)).limit(1)
    const image = await assurerMedia(userId, avant?.imageMediaId, r.image)
    if (image.cree) compte.medias += 1
    const contenu = { vitrineId, slug: r.cle, titre: r.titre, imageMediaId: image.id, ordre: i, actif: true }
    const creeLe = new Date(maintenant.getTime() - (rang * 3 + i + 1) * MS_PAR_HEURE)
    const [realisation] = await db.insert(realisations).values({ id, ...contenu, createdAt: creeLe, updatedAt: creeLe })
      .onConflictDoUpdate({ target: realisations.id, set: { ...contenu, updatedAt: new Date() } }).returning({ cree: sql<boolean>`(xmax = 0)` })
    if (realisation?.cree === true) compte.realisations += 1
  }
  return compte
}

/** Prix saisi dans l'unité courante (francs, euros) vers l'unité mineure de la base (francs, centimes). */
function prixMineur(prix: number | null, devise: DeviseDemo): number | null {
  return prix === null ? null : prix * 10 ** DEVISE_DECIMALES[devise]
}

function additionner(a: Compte, b: Compte): Compte {
  return {
    utilisateurs: a.utilisateurs + b.utilisateurs, vitrines: a.vitrines + b.vitrines, services: a.services + b.services,
    realisations: a.realisations + b.realisations, medias: a.medias + b.medias,
  }
}

/** Crée (ou complète) les vitrines de démonstration. Rejouable : une seconde exécution ne crée rien. Renvoie ce qui a été CRÉÉ. */
export async function creerDemo(maintenant: Date = new Date()): Promise<Compte> {
  let total = { ...AUCUN }
  await assurerLieux()
  for (let debut = 0; debut < PROFESSIONNELS_DEMO.length; debut += LOT_CREATION) {
    const lot = PROFESSIONNELS_DEMO.slice(debut, debut + LOT_CREATION)
    const comptes = await Promise.all(lot.map((pro, i) => creerProfessionnel(pro, debut + i, maintenant)))
    total = comptes.reduce(additionner, total)
  }
  await invaliderCompteursExplorer()
  return total
}

/** Comptes du seed : identifiant préfixé ET adresse du domaine réservé (double verrou : un vrai compte n'est jamais touché). */
function sqlCompteDemo() {
  return and(like(users.id, `${PREFIXE_ID_DEMO}%`), like(users.email, `%@${DOMAINE_EMAIL_DEMO}`))
}

/**
 * Supprime exactement ce que le seed a créé. La suppression du compte emporte vitrine, services, réalisations et lignes `medias` (cascade) ;
 * les fichiers d'images sont retirés par le service médias, comme à la suppression d'un compte. Renvoie ce qui a été SUPPRIMÉ.
 */
export async function viderDemo(): Promise<Compte> {
  const comptes = await db.select({ id: users.id }).from(users).where(sqlCompteDemo())
  if (comptes.length === 0) {
    await retirerLieux()
    return { ...AUCUN }
  }
  const userIds = comptes.map((c) => c.id)
  const vitrineIds = (await db.select({ id: vitrines.id }).from(vitrines).where(inArray(vitrines.userId, userIds))).map((v) => v.id)
  const [nbServices, nbRealisations, nbMedias] = await Promise.all([
    vitrineIds.length === 0 ? 0 : db.$count(services, inArray(services.vitrineId, vitrineIds)),
    vitrineIds.length === 0 ? 0 : db.$count(realisations, inArray(realisations.vitrineId, vitrineIds)),
    db.$count(medias, inArray(medias.userId, userIds)),
  ])
  const supprimes = await db.delete(users).where(and(sqlCompteDemo(), inArray(users.id, userIds))).returning({ id: users.id })
  for (const { id } of supprimes) await deleteAllUserMediaFiles(id)
  await oublierEnvois(userIds)
  await retirerLieux()
  await invaliderCompteursExplorer()
  return { utilisateurs: supprimes.length, vitrines: vitrineIds.length, services: nbServices, realisations: nbRealisations, medias: nbMedias }
}

function decrire(compte: Compte): string {
  return `${compte.utilisateurs} compte(s), ${compte.vitrines} vitrine(s), ${compte.services} service(s), ${compte.realisations} réalisation(s), ${compte.medias} image(s)`
}

async function main(argv: readonly string[]): Promise<void> {
  verifierGardeFou({ nodeEnv: env.NODE_ENV, databaseUrl: env.DATABASE_URL, argv })
  await verifierBaseDeDeveloppement(argv)
  if (argv.includes(OPTION_VIDER)) {
    console.info(`[seed-explorer] supprimé : ${decrire(await viderDemo())}`)
    return
  }
  console.info(`[seed-explorer] créé : ${decrire(await creerDemo())}`)
  console.info('[seed-explorer] à vider avant le lancement : pnpm db:seed:explorer:vider')
}

// Exécution directe seulement (le module est aussi importé par les tests).
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2))
    .then(() => process.exit(0))
    .catch((erreur: unknown) => {
      console.error('Seed Explorer en échec :', erreur instanceof Error ? erreur.message : erreur)
      process.exit(1)
    })
}
