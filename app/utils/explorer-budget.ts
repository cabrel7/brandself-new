// Explorer : tranches de budget et affichage des prix des services. XAF et XOF ont la même valeur : une tranche vaut pour les deux.
import type { CarteServiceExplorerDTO, TrancheBudgetExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_TRANCHES } from '#shared/explorer'
import { DEVISES } from '#shared/compte'
import type { Devise } from '#shared/compte'
import { formatPrix } from '#shared/devises'
import { formatDureeCourte } from '#shared/services'

export type CleTranche = TrancheBudgetExplorerDTO['cle']

export interface TrancheAffichee {
  cle: CleTranche
  titre: string
}

export const TRANCHES_BUDGET: readonly TrancheAffichee[] = [
  { cle: 'moins-25000', titre: 'Moins de 25 000' },
  { cle: '25000-100000', titre: '25 000 à 100 000' },
  { cle: 'plus-100000', titre: 'Plus de 100 000' },
]

export function estCleTranche(valeur: unknown): valeur is CleTranche {
  return typeof valeur === 'string' && (EXPLORER_TRANCHES as readonly string[]).includes(valeur)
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
