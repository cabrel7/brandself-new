// Page Services, « Votre budget » : tranche choisie et services correspondants. La première tranche non vide vient du rendu serveur ; les autres se
// chargent au clic, une seule fois. La réponse d'un clic dépassé est ignorée.
import { ref } from 'vue'
import type { CarteServiceExplorerDTO, PageServicesExplorerDTO, TrancheBudgetExplorerDTO } from '#shared/dto/explorer'
import type { CleTranche } from '~/utils/explorer-budget'

/** Services montrés par tranche : une rangée. */
export const BUDGET_SERVICES_MAX = 4

export function useExplorerBudget(tranches: readonly TrancheBudgetExplorerDTO[], initiaux: readonly CarteServiceExplorerDTO[]) {
  const tranche = ref<CleTranche | null>(tranches.find((t) => t.nombre > 0)?.cle ?? null)
  const services = ref<CarteServiceExplorerDTO[]>([...initiaux].slice(0, BUDGET_SERVICES_MAX))
  const enCours = ref(false)
  const erreur = ref(false)
  const lues = new Map<CleTranche, CarteServiceExplorerDTO[]>()
  if (tranche.value) lues.set(tranche.value, services.value)

  async function charger(cle: CleTranche): Promise<void> {
    erreur.value = false
    const connue = lues.get(cle)
    if (connue) {
      services.value = connue
      enCours.value = false
      return
    }
    enCours.value = true
    try {
      const page = await $fetch<PageServicesExplorerDTO>('/api/explorer/services', { query: { tranche: cle, tri: 'recents', page: 1 } })
      const retenus = unParVitrine(page.services).slice(0, BUDGET_SERVICES_MAX)
      lues.set(cle, retenus)
      if (tranche.value === cle) services.value = retenus
    } catch {
      if (tranche.value === cle) erreur.value = true
    } finally {
      if (tranche.value === cle) enCours.value = false
    }
  }

  function choisir(cle: CleTranche): void {
    if (cle === tranche.value) return
    tranche.value = cle
    void charger(cle)
  }

  function reessayer(): void {
    if (tranche.value) void charger(tranche.value)
  }

  return { tranche, services, enCours, erreur, choisir, reessayer }
}

/** Une personne différente par place tant que c'est possible, puis les autres services dans l'ordre. */
export function unParVitrine(services: readonly CarteServiceExplorerDTO[]): CarteServiceExplorerDTO[] {
  const vues = new Set<string>()
  const premiers = services.filter(({ vitrine }) => !vues.has(vitrine.username) && vues.add(vitrine.username))
  return [...premiers, ...services.filter((service) => !premiers.includes(service))]
}
