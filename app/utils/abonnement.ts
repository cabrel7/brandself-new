import { DEVISES } from '#shared/compte'
import type { Devise } from '#shared/compte'
import { DEVISE_AFFICHAGE } from '#shared/devises'
import type { PrixPeriodeDTO } from '#shared/dto'
import { PAIEMENT_STATUTS_OUVERTS } from '#shared/paiements'
import type { PaiementStatut } from '#shared/paiements'
import { ABONNEMENT_FUSEAU_REPLI, libelleChoixDuree, libelleDureeMois } from '#shared/plans'
import type { PeriodeMois, RessourceQuota } from '#shared/plans'

// S10 : formats et libellés de l'abonnement. Pur (aucune requête) : aucun prix ni limite chiffrée ici,
// tout vient de l'API (CLAUDE.md §4 règle 11).

const LOCALE_FR = 'fr-FR'
const MOIS_PAR_AN = 12
const CHIFFRES_MIN_TELEPHONE = 8

/** Libellé court du nom d'une devise payable (note de la carte Abonnement). */
const NOMS_DEVISES: Readonly<Record<string, string>> = { XAF: 'francs CFA', XOF: 'francs CFA' }

/** Message au visiteur quand le professionnel ne prend plus de réservation ce mois-ci : jamais un mot sur un plan. */
export const MESSAGE_RESERVATIONS_INDISPONIBLES =
  'Ce professionnel ne prend plus de nouvelle réservation en ligne ce mois-ci. Vous pouvez le contacter directement.'

/** Fin de période de grâce : ce que devient le contenu, dit au moment où il compte (bandeau et carte Abonnement). */
export const MESSAGE_APRES_GRACE =
  'Ensuite, votre vitrine repasse au plan gratuit : le contenu en trop est masqué, jamais supprimé.'

/** Libellés des quotas affichés sur la carte du plan gratuit. */
export const LIBELLES_QUOTAS: Readonly<Record<RessourceQuota, string>> = {
  services: 'Services',
  realisations: 'Réalisations',
  temoignages: 'Témoignages',
  reservations_mois: 'Réservations ce mois-ci',
  generations_ia_mois: 'Propositions de l’IA ce mois-ci',
}

function estDeviseConnue(devise: string): devise is Devise {
  return (DEVISES as readonly string[]).includes(devise)
}

/** `48000, 'XAF', 0` -> « 48 000 XAF » (espaces insécables d'Intl) ; EUR et USD avec leur symbole. */
export function formaterMontant(montant: number, devise: string, exposant: number): string {
  const diviseur = 10 ** exposant
  return new Intl.NumberFormat(LOCALE_FR, {
    style: 'currency',
    currency: devise,
    currencyDisplay: estDeviseConnue(devise) ? DEVISE_AFFICHAGE[devise] : 'code',
    minimumFractionDigits: exposant,
    maximumFractionDigits: exposant,
  }).format(montant / diviseur)
}

function fuseauValide(fuseau: string): string {
  try {
    new Intl.DateTimeFormat(LOCALE_FR, { timeZone: fuseau })
    return fuseau
  } catch {
    return ABONNEMENT_FUSEAU_REPLI
  }
}

function formaterJourCivil(annee: number, mois: number, jour: number): string {
  return new Intl.DateTimeFormat(LOCALE_FR, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(annee, mois - 1, jour, 12)))
}

/** `'2026-11-22'` (date locale du dernier jour payé) -> « 22 novembre 2026 ». Chaîne illisible : renvoyée telle quelle. */
export function formaterJourLocal(dateLocale: string): string {
  const morceaux = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateLocale)
  if (!morceaux) return dateLocale
  return formaterJourCivil(Number(morceaux[1]), Number(morceaux[2]), Number(morceaux[3]))
}

/**
 * Dernier jour INCLUS d'une échéance exclusive (`expireLe`, `graceJusquau`, `abonnementExpireLe`) :
 * la date, dans le fuseau du compte, de l'instant qui précède l'échéance. « Jusqu'au 22 novembre »
 * veut dire que le 22 est encore couvert.
 */
export function dernierJourAvant(echeanceIso: string, fuseau: string): string {
  const echeance = new Date(echeanceIso)
  if (Number.isNaN(echeance.getTime())) return echeanceIso
  const parties = new Intl.DateTimeFormat(LOCALE_FR, {
    day: 'numeric', month: 'numeric', year: 'numeric', timeZone: fuseauValide(fuseau),
  }).formatToParts(new Date(echeance.getTime() - 1))
  const lire = (type: string): number => Number(parties.find((p) => p.type === type)?.value)
  return formaterJourCivil(lire('year'), lire('month'), lire('day'))
}

/** Premier jour du mois suivant, dans le fuseau de la vitrine : fin du quota mensuel de réservations. */
export function premierJourMoisSuivant(maintenant: Date, fuseau: string): string {
  const parties = new Intl.DateTimeFormat(LOCALE_FR, {
    month: 'numeric', year: 'numeric', timeZone: fuseauValide(fuseau),
  }).formatToParts(maintenant)
  const annee = Number(parties.find((p) => p.type === 'year')?.value)
  const mois = Number(parties.find((p) => p.type === 'month')?.value)
  const suivant = mois === MOIS_PAR_AN ? { annee: annee + 1, mois: 1 } : { annee, mois: mois + 1 }
  return formaterJourCivil(suivant.annee, suivant.mois, 1)
}

/** « Il vous reste 31 jours. » ; le dernier jour est dit comme tel. */
export function libelleJoursRestants(jours: number): string {
  if (jours <= 0) return 'C’est le dernier jour de votre abonnement.'
  return `Il vous reste ${jours} ${jours > 1 ? 'jours' : 'jour'}.`
}

/** « 6 mois » : durée seule (précision de prix, récapitulatifs). */
export function libellePeriode(mois: PeriodeMois | number): string {
  return libelleDureeMois(mois)
}

/** « 6 mois (semestre) » : libellé d'un choix de durée (sélecteurs de /tarifs et du studio). */
export function libelleChoixPeriode(mois: PeriodeMois | number): string {
  return libelleChoixDuree(mois)
}

/**
 * Montant TTC réellement payé pour une durée : frais compris quand le client les supporte (`montantAffiche`), sinon le
 * prix du plan (`montant`). C'est ce montant qui s'affiche partout où le client paie, et qui part en `prixAffiche`.
 */
export function montantPaye(prix: PrixPeriodeDTO, moyenId?: string): number {
  // Les frais dépendent du moyen : le montant du moyen choisi prime, puis celui du premier moyen, puis le prix du plan.
  const parMoyen = moyenId === undefined || moyenId === '' ? undefined : prix.montantAfficheParMoyen?.[moyenId]
  return parMoyen ?? prix.montantAffiche ?? prix.montant
}

/** Prix mensuel réellement payé : le TTC lissé sur la période (égal à `montantParMois` quand aucun frais n'est ajouté). */
export function montantParMoisPaye(prix: PrixPeriodeDTO, moyenId?: string): number {
  const paye = montantPaye(prix, moyenId)
  return paye === prix.montant ? prix.montantParMois : Math.round(paye / prix.periodeMois)
}

/** Seconde ligne d'un choix de durée : le prix payé pour la période, puis l'avantage s'il y en a un. */
export function detailPeriode(prix: PrixPeriodeDTO, devise: string, exposant: number, moyenId?: string): string {
  const montant = formaterMontant(montantPaye(prix, moyenId), devise, exposant)
  if (prix.miseEnAvant) return `${montant} · le plus avantageux`
  return prix.remisePct > 0 ? `${montant} · plus avantageux` : montant
}

/** 409 `PRIX_CHANGE` : le prix est rechargé, le client le revoit avant de payer. Aucun paiement n'a été créé. */
export const MESSAGE_PRIX_CHANGE = 'Le prix a changé. Veuillez vérifier le nouveau montant avant de payer.'
/** Corps refusé alors que la page affichait un formulaire valide : page ouverte avant un déploiement. */
export const MESSAGE_ACTUALISER_PAGE = 'Veuillez actualiser la page.'

/** Corps de `POST /api/studio/abonnement/paiements` : `prixAffiche` est le montant que le client a sous les yeux. */
export function corpsInitiationPaiement(saisie: {
  prix: PrixPeriodeDTO
  devise: string
  moyen: string
  telephone: string
}): { periodeMois: PeriodeMois, devise: string, moyen: string, telephone: string, prixAffiche: number } {
  return {
    periodeMois: saisie.prix.periodeMois,
    devise: saisie.devise,
    moyen: saisie.moyen,
    telephone: chiffresTelephone(saisie.telephone),
    prixAffiche: montantPaye(saisie.prix, saisie.moyen),
  }
}

/** Chiffres seuls d'une saisie de numéro : espaces, points, tirets et « + » retirés. */
export function chiffresTelephone(saisie: string): string {
  return saisie.replace(/\D/g, '')
}

export function telephoneSaisiPlausible(saisie: string): boolean {
  return chiffresTelephone(saisie).length >= CHIFFRES_MIN_TELEPHONE
}

/** Nom de la devise du paiement quand elle diffère de celle du compte (« francs CFA »). */
export function nomDevise(devise: string): string {
  return Object.hasOwn(NOMS_DEVISES, devise) ? (NOMS_DEVISES[devise] ?? devise) : devise
}

/** Un paiement est « en cours » tant que le fournisseur n'a pas rendu de statut final. */
export function paiementEstOuvert(statut: PaiementStatut): boolean {
  return (PAIEMENT_STATUTS_OUVERTS as readonly string[]).includes(statut)
}

/** Sans chiffre : le calendrier des rappels est réglé dans l'administration et peut changer. */
export function phraseRappels(): string {
  return 'Nous vous prévenons par e-mail avant la fin de votre abonnement, pendant la période de grâce, puis à la fin de celle-ci.'
}
