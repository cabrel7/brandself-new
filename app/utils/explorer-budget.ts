// Explorer : tranches de budget et affichage des prix des services. XAF et XOF ont la même valeur : une tranche vaut pour les deux.
import type { CarteServiceExplorerDTO, TrancheBudgetExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_BUDGET_PALIER_BAS, EXPLORER_BUDGET_PALIER_HAUT, EXPLORER_CHEMIN, EXPLORER_DEVISES_BUDGET, EXPLORER_TRANCHES } from '#shared/explorer'
import { DEVISES } from '#shared/compte'
import type { Devise } from '#shared/compte'
import { formatPrix } from '#shared/devises'
import { formatDureeCourte } from '#shared/services'

export type CleTranche = TrancheBudgetExplorerDTO['cle']

export interface TrancheAffichee {
  cle: CleTranche
  titre: string
  detail: string
}

export const TRANCHES_BUDGET: readonly TrancheAffichee[] = [
  { cle: 'moins-25000', titre: 'Moins de 25 000', detail: 'Un premier rendez-vous, une séance' },
  { cle: '25000-100000', titre: '25 000 à 100 000', detail: 'Un livrable précis' },
  { cle: 'plus-100000', titre: 'Plus de 100 000', detail: 'Un projet complet' },
]

export function estCleTranche(valeur: unknown): valeur is CleTranche {
  return typeof valeur === 'string' && (EXPLORER_TRANCHES as readonly string[]).includes(valeur)
}

export function trancheDe(montant: number): CleTranche {
  if (montant < EXPLORER_BUDGET_PALIER_BAS) return 'moins-25000'
  return montant <= EXPLORER_BUDGET_PALIER_HAUT ? '25000-100000' : 'plus-100000'
}

export function hrefServices(tranche?: CleTranche): string {
  return tranche === undefined ? `${EXPLORER_CHEMIN}/services` : `${EXPLORER_CHEMIN}/services?tranche=${tranche}`
}

export interface PrixAffiche {
  /** « 150 000 » */
  nombre: string
  /** « XAF » */
  devise: string
}

function estDevise(code: string): code is Devise {
  return (DEVISES as readonly string[]).includes(code)
}

const LOCALE = 'fr-FR'

/** Prix d'un service, formaté par le formateur de l'application (`formatPrix`) ; XOF, absent de la liste des devises gérées, garde la même mise en forme. */
export function prixAffiche(service: Pick<CarteServiceExplorerDTO, 'tarif' | 'prixMontant' | 'prixDevise'>): PrixAffiche | null {
  if (service.tarif !== 'payant' || service.prixMontant === null || service.prixDevise === null) return null
  // « 30 € » plutôt que « 30,00 € » : les centimes ne s'affichent que s'il y en a.
  const texte = estDevise(service.prixDevise)
    ? formatPrix(service.prixMontant, service.prixDevise).replace(/,00(?=\D*$)/, '')
    : `${new Intl.NumberFormat(LOCALE).format(service.prixMontant)} ${service.prixDevise}`
  const coupure = texte.search(/[\s\u00a0\u202f](?=[^\s\u00a0\u202f]*$)/)
  return coupure < 0 ? { nombre: texte, devise: '' } : { nombre: texte.slice(0, coupure), devise: texte.slice(coupure + 1) }
}

const LIBELLES_SANS_PRIX = { gratuit: 'Gratuit', devis: 'Sur devis', payant: 'Prix à confirmer' } as const

export function libelleSansPrix(tarif: CarteServiceExplorerDTO['tarif']): string {
  return LIBELLES_SANS_PRIX[tarif]
}

const MINUTES_PAR_HEURE = 60

/** « 45 min », « 1 h 30 », « 10 h » ; `null` si la durée n'est pas connue (rien n'est affiché). */
export function dureeLisible(dureeMin: number | null): string | null {
  if (dureeMin === null) return null
  if (dureeMin < MINUTES_PAR_HEURE) return formatDureeCourte(dureeMin)
  const reste = dureeMin % MINUTES_PAR_HEURE
  const heures = `${Math.floor(dureeMin / MINUTES_PAR_HEURE)} h`
  return reste === 0 ? heures : `${heures} ${String(reste).padStart(2, '0')}`
}

export interface GroupeServices {
  cle: CleTranche | 'autre-devise' | 'sans-prix'
  titre: string
  services: CarteServiceExplorerDTO[]
}

const TITRES_HORS_TRANCHE = { 'autre-devise': 'En euros ou en dollars', 'sans-prix': 'Gratuit ou sur devis' } as const

/** Tranche d'un service, avec la règle du serveur : payant, en XAF ou XOF. `null` : gratuit, sur devis ou autre devise (un montant en centimes). */
export function trancheDuService(service: Pick<CarteServiceExplorerDTO, 'tarif' | 'prixMontant' | 'prixDevise'>): CleTranche | null {
  if (service.tarif !== 'payant' || service.prixMontant === null) return null
  return (EXPLORER_DEVISES_BUDGET as readonly (string | null)[]).includes(service.prixDevise) ? trancheDe(service.prixMontant) : null
}

/** Regroupe les lignes CONSÉCUTIVES de même tranche (la liste arrive triée) : un titre de tranche par groupe. */
export function grouperServices(services: readonly CarteServiceExplorerDTO[]): GroupeServices[] {
  const groupes: GroupeServices[] = []
  for (const service of services) {
    const cle: GroupeServices['cle'] = trancheDuService(service) ?? (service.tarif === 'payant' && service.prixMontant !== null ? 'autre-devise' : 'sans-prix')
    const dernier = groupes.at(-1)
    if (dernier && cle === dernier.cle) dernier.services.push(service)
    else groupes.push({ cle, titre: cle === 'sans-prix' || cle === 'autre-devise' ? TITRES_HORS_TRANCHE[cle] : (TRANCHES_BUDGET.find((t) => t.cle === cle)?.titre ?? ''), services: [service] })
  }
  return groupes
}
