// Explorer côté studio : le choix d'apparaître ou non, le métier rattaché à la liste d'Explorer, l'avis de prévenance.
// Prudence : « apparaît » ne s'affiche qu'après la réponse du serveur (l'interrupteur reste sur la valeur serveur
// pendant l'écriture). Studio sans rendu serveur : le chargement est client et toujours frais.
import { computed, ref } from 'vue'
import type { MetierExplorerDTO, StudioExplorerDTO } from '#shared/dto'
import { EXPLORER_RECHERCHE_MIN, etatStudioExplorer } from '#shared/explorer'
import type { EtatStudioExplorer, ManqueExplorer } from '#shared/explorer'

const CLE_EXPLORER = 'studio-explorer'
const ROUTE_EXPLORER = '/api/studio/explorer'
const DELAI_RECHERCHE_MS = 250

export const MESSAGE_EXPLORER_CHARGEMENT = 'Nous n’avons pas pu charger vos réglages Explorer.'
const ERREUR_BASCULE = 'Nous n’avons pas pu enregistrer votre choix. Réessayez dans un instant.'
const ERREUR_TROP_DE_CHANGEMENTS = 'Vous avez changé de choix plusieurs fois : réessayez dans un moment.'
const ERREUR_EXCLUE = 'Votre vitrine ne peut pas apparaître dans Explorer.'
const ERREUR_METIER = 'Nous n’avons pas pu enregistrer ce métier. Réessayez dans un instant.'
const ERREUR_METIER_INTROUVABLE = 'Ce métier n’est plus dans la liste. Choisissez-en un autre.'
const ERREUR_RECHERCHE = 'La recherche ne fonctionne pas pour le moment. Réessayez dans un instant.'
const ERREUR_AVIS = 'Nous n’avons pas pu enregistrer votre réponse. Réessayez dans un instant.'

/** Ce qui manque pour apparaître : libellé et écran où le corriger (sans écran : rien à faire côté vitrine). */
export interface ActionManqueExplorer {
  libelle: string
  to: string | null
}

/**
 * Le métier n'est pas un manque : il sert seulement aux pages par catégorie. Partiel à dessein :
 * un manque inconnu de cette table est ignoré, jamais affiché en clair.
 */
const ACTIONS_MANQUES: Partial<Record<ManqueExplorer, ActionManqueExplorer>> = {
  publication: { libelle: 'Publier votre vitrine', to: '/studio' },
  photo: { libelle: 'Ajouter votre photo', to: '/studio/profil' },
  nom: { libelle: 'Renseigner votre nom', to: '/studio/profil' },
  lieu: { libelle: 'Indiquer votre ville', to: '/studio/profil' },
  accroche: { libelle: 'Écrire votre accroche', to: '/studio/profil' },
  service: { libelle: 'Publier au moins un service', to: '/studio/services' },
}

const MANQUE_PAYS_FERME: ActionManqueExplorer = {
  libelle: 'Explorer n’est pas encore ouvert dans votre pays.',
  to: null,
}

/** Liste des manques à afficher, dans l'ordre reçu. Un pays fermé remplace le lien « ville » par un message sobre. */
export function actionsManquesExplorer(explorer: Pick<StudioExplorerDTO, 'manques' | 'paysOuvert'>): ActionManqueExplorer[] {
  const actions: ActionManqueExplorer[] = []
  for (const manque of explorer.manques) {
    if (manque === 'lieu' && !explorer.paysOuvert) {
      actions.push(MANQUE_PAYS_FERME)
      continue
    }
    const action = ACTIONS_MANQUES[manque]
    if (action) actions.push(action)
  }
  return actions
}

const VALEURS_COURTES: Record<EtatStudioExplorer, string> = {
  visible: 'Visible',
  prevue: 'Prévue',
  en_attente: 'En attente',
  retiree: 'Non',
  exclue: 'Indisponible',
}

/** Valeur courte de la ligne « Explorer » de l'accueil du studio. */
export function valeurCourteExplorer(etat: EtatStudioExplorer | null): string {
  return etat ? VALEURS_COURTES[etat] : ''
}

const PHRASES_CARTE: Record<EtatStudioExplorer, string> = {
  visible: 'Votre vitrine apparaît dans Explorer. Vous pouvez vous retirer quand vous voulez.',
  prevue: 'Votre vitrine apparaîtra bientôt dans Explorer. Vous pouvez vous retirer quand vous voulez.',
  en_attente: 'Votre vitrine apparaîtra dans Explorer dès qu’elle sera complète. Vous pouvez vous retirer quand vous voulez.',
  retiree: 'Vous n’apparaissez pas dans Explorer. Vous pouvez changer d’avis quand vous voulez.',
  exclue: 'Votre vitrine n’est pas disponible dans Explorer.',
}

/**
 * Phrase de la carte de fin d'inscription, selon l'état RÉEL : jamais une promesse de visibilité quand la vitrine n'apparaît pas
 * (interrupteur sur « non », vitrine incomplète ou retirée par la modération).
 */
export function phraseCarteExplorer(etat: EtatStudioExplorer | null): string {
  return etat ? PHRASES_CARTE[etat] : ''
}

/** Date d'apparition prévue, dans le fuseau du compte. */
export function formaterJourExplorer(iso: string, fuseau: string): string {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: fuseau }).format(new Date(iso))
}

export function useStudioExplorer() {
  const { data, status, error, refresh } = useFetch<{ explorer: StudioExplorerDTO }>(ROUTE_EXPLORER, {
    key: CLE_EXPLORER,
    server: false,
    lazy: true,
    getCachedData: () => undefined,
  })

  const explorer = computed(() => data.value?.explorer ?? null)
  const etat = computed<EtatStudioExplorer | null>(() => (explorer.value ? etatStudioExplorer(explorer.value) : null))
  const enChargement = computed(() => !data.value && !error.value && (status.value === 'pending' || status.value === 'idle'))
  const enErreur = computed(() => Boolean(error.value) && !data.value)
  const manques = computed(() => (explorer.value ? actionsManquesExplorer(explorer.value) : []))
  const avisAVoir = computed(() => explorer.value?.avisAVoir === true)
  /** Le propriétaire ne peut pas se réactiver sous exclusion, mais peut toujours se retirer. */
  const interrupteurBloque = computed(() => Boolean(explorer.value?.exclusion) && explorer.value?.interrupteur !== true)

  function appliquer(reponse: { explorer: StudioExplorerDTO }): void {
    data.value = reponse
  }

  // Interrupteur.
  const bascule = ref(false)
  const erreurBascule = ref('')

  async function basculer(actif: boolean): Promise<void> {
    if (bascule.value || !explorer.value || explorer.value.interrupteur === actif) return
    bascule.value = true
    erreurBascule.value = ''
    try {
      appliquer(await $fetch<{ explorer: StudioExplorerDTO }>(ROUTE_EXPLORER, { method: 'PUT', body: { actif } }))
    }
    catch (e) {
      const erreur = lireErreurApi(e)
      if (erreur.statut === 429) erreurBascule.value = ERREUR_TROP_DE_CHANGEMENTS
      else if (erreur.code === 'EXPLORER_EXCLUE') {
        const motif = erreur.donnees.motif
        erreurBascule.value = typeof motif === 'string' && motif !== '' ? `${ERREUR_EXCLUE} Motif : ${motif}` : ERREUR_EXCLUE
        await refresh()
      }
      else erreurBascule.value = ERREUR_BASCULE
    }
    finally {
      bascule.value = false
    }
  }

  // Métier : recherche temporisée ; une réponse tardive d'une ancienne saisie est ignorée.
  const requete = ref('')
  const resultats = ref<MetierExplorerDTO[]>([])
  const rechercheEnCours = ref(false)
  const erreurRecherche = ref('')
  let numeroRecherche = 0

  const rechercheActive = computed(() => requete.value.trim().length >= EXPLORER_RECHERCHE_MIN)
  const aucunResultat = computed(() => rechercheActive.value && !rechercheEnCours.value && !erreurRecherche.value && resultats.value.length === 0)

  async function chercher(): Promise<void> {
    const numero = ++numeroRecherche
    const q = requete.value.trim()
    erreurRecherche.value = ''
    if (q.length < EXPLORER_RECHERCHE_MIN) {
      resultats.value = []
      rechercheEnCours.value = false
      return
    }
    rechercheEnCours.value = true
    try {
      const reponse = await $fetch<{ metiers: MetierExplorerDTO[] }>(`${ROUTE_EXPLORER}/metiers`, { query: { q } })
      if (numero === numeroRecherche) resultats.value = reponse.metiers
    }
    catch {
      if (numero === numeroRecherche) {
        resultats.value = []
        erreurRecherche.value = ERREUR_RECHERCHE
      }
    }
    finally {
      if (numero === numeroRecherche) rechercheEnCours.value = false
    }
  }

  const chercherTemporise = useDebounceFn(chercher, DELAI_RECHERCHE_MS)

  function saisir(valeur: string): void {
    requete.value = valeur
    // Une saisie trop courte vide la liste tout de suite, sans attendre la temporisation.
    if (valeur.trim().length < EXPLORER_RECHERCHE_MIN) void chercher()
    else void chercherTemporise()
  }

  function reinitialiserRecherche(): void {
    numeroRecherche++
    requete.value = ''
    resultats.value = []
    rechercheEnCours.value = false
    erreurRecherche.value = ''
  }

  const metierEnCours = ref(false)
  const erreurMetier = ref('')

  async function choisirMetier(metierId: string): Promise<boolean> {
    if (metierEnCours.value) return false
    metierEnCours.value = true
    erreurMetier.value = ''
    try {
      appliquer(await $fetch<{ explorer: StudioExplorerDTO }>(`${ROUTE_EXPLORER}/metier`, { method: 'PUT', body: { metierId } }))
      reinitialiserRecherche()
      return true
    }
    catch (e) {
      erreurMetier.value = lireErreurApi(e).code === 'METIER_INTROUVABLE' ? ERREUR_METIER_INTROUVABLE : ERREUR_METIER
      return false
    }
    finally {
      metierEnCours.value = false
    }
  }

  // Avis de prévenance.
  const avisEnCours = ref(false)
  const erreurAvis = ref('')

  async function marquerAvisVu(): Promise<boolean> {
    if (avisEnCours.value) return false
    avisEnCours.value = true
    erreurAvis.value = ''
    try {
      appliquer(await $fetch<{ explorer: StudioExplorerDTO }>(`${ROUTE_EXPLORER}/avis-vu`, { method: 'POST', body: {} }))
      return true
    }
    catch {
      erreurAvis.value = ERREUR_AVIS
      return false
    }
    finally {
      avisEnCours.value = false
    }
  }

  return {
    explorer, etat, enChargement, enErreur, refresh, manques, avisAVoir, interrupteurBloque,
    bascule, erreurBascule, basculer,
    requete, resultats, rechercheEnCours, erreurRecherche, rechercheActive, aucunResultat, saisir, reinitialiserRecherche,
    metierEnCours, erreurMetier, choisirMetier,
    avisEnCours, erreurAvis, marquerAvisVu,
  }
}
