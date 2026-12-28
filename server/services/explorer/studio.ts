// Explorer v1, côté studio : état de « Apparaître dans Explorer » du professionnel connecté, interrupteur, choix du métier, recherche de métiers
// et avis. TOUT est scopé par `userId` (session) : aucune route ne fournit jamais un identifiant de vitrine. Le motif d'une exclusion n'est
// renvoyé qu'au propriétaire (DTO studio, données de l'erreur de SA requête) : jamais dans un journal ni une réponse publique.
// Décisions : une vitrine complète apparaît PAR DÉFAUT (`explorer_ouvert_le` posé à la création, `explorer_choisi_le` NULL) ;
// `explorer_choisi_le` = dernière décision EXPLICITE (oui comme non) ; interrupteur = `explorer_ouvert_le IS NOT NULL` ; l'exclusion l'emporte.
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import { users, vitrines } from '../../../shared/db/schema'
import type { MetierExplorerDTO, StudioExplorerDTO } from '../../../shared/dto/explorer'
import {
  EXPLORER_INTERRUPTEUR_FENETRE_SECONDES,
  EXPLORER_INTERRUPTEUR_LIMITE,
  EXPLORER_METIERS_MAX,
  EXPLORER_NIVEAU_METIER,
  EXPLORER_RECHERCHE_MIN,
  evaluerExplorable,
  normaliserTerme,
} from '../../../shared/explorer'
import { ConflictError, NotFoundError, UnprocessableError } from '../../exceptions/http'
import { db } from '../../utils/db'
import { enforceLimit } from '../limiteur'
import { sqlVitrinePublique } from '../visibilite'
import { invaliderCompteursExplorer } from './compteurs'
import { echapperLike } from './pertinence'
import { sqlVitrineExplorable } from './visibilite'

const CLE_LIMITE_INTERRUPTEUR = 'explorer-interrupteur:'
const SEPARATEUR_CHEMIN = ' › '

/** Une seule lecture de la vitrine du compte : colonnes, prédicat de visibilité de la base (autorité) et rattachements. */
async function lireEtat(userId: string, now: Date): Promise<StudioExplorerDTO> {
  const [ligne] = await db
    .select({
      ouvertLe: vitrines.explorerOuvertLe,
      choisiLe: vitrines.explorerChoisiLe,
      avisVuLe: vitrines.explorerAvisVuLe,
      excluLe: vitrines.explorerExcluLe,
      motif: vitrines.explorerExclusionMotif,
      visible: sql<boolean>`${sqlVitrineExplorable(now)}`,
      publique: sql<boolean>`${sqlVitrinePublique()}`,
      photo: sql<boolean>`${vitrines.photoMediaId} IS NOT NULL`,
      prenom: vitrines.prenom,
      nom: vitrines.nom,
      ville: vitrines.ville,
      accroche: vitrines.accroche,
      paysOuvert: sql<boolean>`EXISTS (SELECT 1 FROM pays p WHERE p.code = upper(btrim(${vitrines.pays})) AND p.explorer_ouvert)`,
      servicesActifs: sql<number>`(SELECT count(*)::int FROM services s WHERE s.vitrine_id = ${vitrines.id} AND s.actif)`,
      villeReconnue: sql<string | null>`(SELECT ev.libelle FROM explorer_villes ev
        WHERE ev.id = ${vitrines.explorerVilleId} AND ev.actif AND ev.pays_code = upper(btrim(${vitrines.pays})))`,
      metierId: vitrines.explorerMetierId,
      metierLibelle: sql<string | null>`(SELECT m.libelle FROM explorer_categories m WHERE m.id = ${vitrines.explorerMetierId})`,
      metierChemin: sql<string | null>`(SELECT concat_ws(${SEPARATEUR_CHEMIN}, d.libelle, c.libelle, m.libelle)
        FROM explorer_categories m
          JOIN explorer_categories c ON c.id = m.parent_id
          JOIN explorer_categories d ON d.id = c.parent_id
        WHERE m.id = ${vitrines.explorerMetierId})`,
    })
    .from(vitrines)
    // Jointure sur la clé primaire du titulaire : drizzle qualifie alors les colonnes (`"vitrines"."id"`). Sans jointure il les écrit nues,
    // et `s.vitrine_id = "id"` des sous-requêtes corrélées se lirait comme `s.id` (jamais le résultat voulu).
    .innerJoin(users, eq(users.id, vitrines.userId))
    .where(eq(vitrines.userId, userId))
    .limit(1)
  if (!ligne) throw new NotFoundError('VITRINE_INTROUVABLE')

  const { manques } = evaluerExplorable({
    publique: ligne.publique,
    photo: ligne.photo,
    prenom: ligne.prenom,
    nom: ligne.nom,
    ville: ligne.ville,
    paysOuvert: ligne.paysOuvert,
    accroche: ligne.accroche,
    servicesActifs: ligne.servicesActifs,
  })
  const metier: MetierExplorerDTO | null =
    ligne.metierId !== null && ligne.metierLibelle !== null
      ? { id: ligne.metierId, libelle: ligne.metierLibelle, chemin: ligne.metierChemin ?? ligne.metierLibelle }
      : null
  return {
    interrupteur: ligne.ouvertLe !== null,
    visible: ligne.visible,
    ouvertLe: ligne.ouvertLe === null ? null : ligne.ouvertLe.toISOString(),
    exclusion: ligne.excluLe !== null && ligne.motif !== null ? { motif: ligne.motif } : null,
    manques,
    metier,
    villeReconnue: ligne.villeReconnue,
    paysOuvert: ligne.paysOuvert,
    avisAVoir: ligne.ouvertLe !== null && ligne.choisiLe === null && ligne.avisVuLe === null && ligne.excluLe === null,
  }
}

export function lireStudioExplorer(userId: string, now: Date = new Date()): Promise<StudioExplorerDTO> {
  return lireEtat(userId, now)
}

/**
 * Interrupteur « Apparaître dans Explorer ». Au plus EXPLORER_INTERRUPTEUR_LIMITE changements par fenêtre et par utilisateur (sinon activer et
 * désactiver en boucle remonterait la vitrine en tête des nouveautés). « Oui » sur une vitrine exclue : 409 `EXPLORER_EXCLUE` (rien n'est
 * modifié) ; se retirer reste toujours possible.
 */
export async function changerInterrupteur(userId: string, actif: boolean, now: Date = new Date()): Promise<StudioExplorerDTO> {
  await enforceLimit(`${CLE_LIMITE_INTERRUPTEUR}${userId}`, EXPLORER_INTERRUPTEUR_LIMITE, EXPLORER_INTERRUPTEUR_FENETRE_SECONDES)
  const vitrineId = await db.transaction(async (tx) => {
    // Verrou de ligne : une exclusion validée entre-temps est vue ici (la ligne est relue après l'attente du verrou).
    const [courante] = await tx
      .select({ id: vitrines.id, excluLe: vitrines.explorerExcluLe, motif: vitrines.explorerExclusionMotif })
      .from(vitrines)
      .where(eq(vitrines.userId, userId))
      .for('update')
    if (!courante) throw new NotFoundError('VITRINE_INTROUVABLE')

    if (!actif) {
      await tx.update(vitrines).set({ explorerOuvertLe: null, explorerChoisiLe: now }).where(eq(vitrines.id, courante.id))
      return courante.id
    }
    const modifiees = await tx
      .update(vitrines)
      .set({
        explorerOuvertLe: sql`CASE WHEN ${vitrines.explorerOuvertLe} IS NOT NULL AND ${vitrines.explorerOuvertLe} <= ${now} THEN ${vitrines.explorerOuvertLe} ELSE ${now} END`,
        explorerChoisiLe: now,
      })
      .where(and(eq(vitrines.id, courante.id), isNull(vitrines.explorerExcluLe)))
      .returning({ id: vitrines.id })
    if (modifiees.length === 0) {
      const [relue] = await tx.select({ motif: vitrines.explorerExclusionMotif }).from(vitrines).where(eq(vitrines.id, courante.id))
      throw new ConflictError('EXPLORER_EXCLUE', { motif: relue?.motif ?? courante.motif })
    }
    return courante.id
  })
  // Après le commit, jamais dedans. Journal sans donnée personnelle (ni motif, ni nom).
  await invaliderCompteursExplorer()
  console.info({ explorer: 'interrupteur', vitrineId, actif, le: now.toISOString() })
  return lireEtat(userId, now)
}

/** Rattache la vitrine à UN métier de niveau 3, actif sous des ancêtres actifs. Le texte libre `vitrines.metier` n'est jamais modifié. */
export async function choisirMetier(userId: string, metierId: string, now: Date = new Date()): Promise<StudioExplorerDTO> {
  await db.transaction(async (tx) => {
    const [courante] = await tx.select({ id: vitrines.id }).from(vitrines).where(eq(vitrines.userId, userId)).for('update')
    if (!courante) throw new NotFoundError('VITRINE_INTROUVABLE')
    const valide = await tx.execute<{ id: string }>(sql`
      SELECT m.id FROM explorer_categories m
        JOIN explorer_categories c ON c.id = m.parent_id
        JOIN explorer_categories d ON d.id = c.parent_id
      WHERE m.id = ${metierId} AND m.niveau = ${EXPLORER_NIVEAU_METIER} AND m.actif AND c.actif AND d.actif`)
    if (valide.rows.length === 0) throw new UnprocessableError('METIER_INTROUVABLE')
    await tx.update(vitrines).set({ explorerMetierId: metierId, updatedAt: now }).where(eq(vitrines.id, courante.id))
  })
  await invaliderCompteursExplorer()
  return lireEtat(userId, now)
}

type LigneMetier = { id: string, libelle: string, chemin: string }

/**
 * Métiers proposés pour une saisie : libellé ou synonyme qui CONTIENT le terme (accents et casse ignorés). Une catégorie de niveau 1 ou 2 trouvée
 * propose ses métiers de niveau 3 descendants, jamais elle-même. Au plus EXPLORER_METIERS_MAX, uniquement actifs sous des ancêtres actifs.
 */
export async function rechercherMetiers(saisie: string): Promise<MetierExplorerDTO[]> {
  const terme = normaliserTerme(saisie)
  if (terme.length < EXPLORER_RECHERCHE_MIN) return []
  const contient = `%${echapperLike(terme)}%`
  const resultat = await db.execute<LigneMetier>(sql`
    WITH RECURSIVE trouvees AS (
      SELECT c.id FROM explorer_categories c
      WHERE c.actif AND (
        lower(f_unaccent(c.libelle)) LIKE ${contient}
        OR EXISTS (SELECT 1 FROM explorer_synonymes s WHERE s.categorie_id = c.id AND s.terme_normalise LIKE ${contient}))
    ), sous AS (
      SELECT id FROM trouvees
      UNION
      SELECT c.id FROM explorer_categories c JOIN sous ON c.parent_id = sous.id WHERE c.actif
    )
    SELECT m.id, m.libelle, concat_ws(${SEPARATEUR_CHEMIN}, d.libelle, c.libelle, m.libelle) AS chemin
    FROM explorer_categories m
      JOIN explorer_categories c ON c.id = m.parent_id
      JOIN explorer_categories d ON d.id = c.parent_id
    WHERE m.id IN (SELECT id FROM sous) AND m.niveau = ${EXPLORER_NIVEAU_METIER} AND m.actif AND c.actif AND d.actif
    ORDER BY (m.id IN (SELECT id FROM trouvees)) DESC, m.libelle, m.id
    LIMIT ${EXPLORER_METIERS_MAX}`)
  return resultat.rows.map((ligne) => ({ id: ligne.id, libelle: ligne.libelle, chemin: ligne.chemin }))
}

/**
 * « J'ai vu l'avis » : pose la date UNE fois, seulement si l'avis est à voir (ouverte par défaut, sans décision, non exclue). Idempotent ;
 * sans avis à voir, aucune écriture. Voir l'avis n'est PAS une décision : `explorer_choisi_le` reste inchangé.
 */
export async function marquerAvisVu(userId: string, now: Date = new Date()): Promise<StudioExplorerDTO> {
  await db
    .update(vitrines)
    .set({ explorerAvisVuLe: now })
    .where(and(
      eq(vitrines.userId, userId),
      isNotNull(vitrines.explorerOuvertLe),
      isNull(vitrines.explorerChoisiLe),
      isNull(vitrines.explorerAvisVuLe),
      isNull(vitrines.explorerExcluLe),
    ))
  return lireEtat(userId, now)
}
