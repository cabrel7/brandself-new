<script setup lang="ts">
import { optionsAffichees } from '~/utils/explorer-filtres'
import type { ListePhrase } from '~/utils/explorer-filtres'

// Les filtres d'une liste en une phrase à compléter : « Je cherche [tous les domaines] [partout] ». Vrai formulaire GET à listes natives. Avec
// JavaScript, chaque choix s'applique aussitôt (pas de bouton) ; sans, le bouton est là (requête CSS `scripting`, donc rien ne saute au chargement).
// Un choix qui ne donnerait rien est désactivé. Le slot ajoute un champ à la phrase (le nom d'un professionnel).
const props = withDefaults(defineProps<{
  listes: readonly ListePhrase[]
  /** Chemin de la page (envoi sans JavaScript). */
  action: string
  /** Adresse propre (sans paramètre vide) des valeurs lues dans le formulaire. */
  versHref: (valeurs: Record<string, string>) => string
  /** Paramètres à garder d'un choix à l'autre. */
  gardes?: Readonly<Record<string, string>>
  debut?: string
  libelleAction: string
}>(), { gardes: () => ({}), debut: 'Je cherche' })

const TEXTE_AIDE = 'La liste se met à jour dès que vous choisissez.'
const RETRAIT_VILLE = '\u00a0\u00a0\u00a0'
const classeTexte = 'font-(family-name:--font-titre) text-[clamp(1.375rem,2.2vw,1.75rem)] font-medium'

const idAide = useId()
const formulaire = ref<HTMLFormElement | null>(null)
/** La page est recréée à chaque adresse : la liste qu'on vient de changer reprend le focus (clavier, lecteur d'écran). */
const dernierChoix = useState<string | null>('explorer-phrase-focus', () => null)

/** Au clavier, certains navigateurs changent une liste fermée à chaque flèche : on attend la fin du parcours (une page et une requête par pause). */
const DELAI_CLAVIER_MS = 400
let auClavier = false
let attente: number | undefined
const router = useRouter()

/** `remplacer` : l'adresse en cours est corrigée sans entrée d'historique (le bouton Retour garde son sens). */
async function envoyer({ choix = null, remplacer = false }: { choix?: string | null, remplacer?: boolean } = {}): Promise<void> {
  window.clearTimeout(attente)
  if (!formulaire.value) return
  const valeurs: Record<string, string> = {}
  for (const [nom, valeur] of new FormData(formulaire.value)) {
    if (typeof valeur === 'string' && valeur.trim() !== '') valeurs[nom] = valeur.trim()
  }
  const href = props.versHref(valeurs)
  if (router.resolve(href).fullPath === router.currentRoute.value.fullPath) return
  dernierChoix.value = choix
  await navigateTo(href, { replace: remplacer })
}

function noterClavier(oui: boolean): void {
  auClavier = oui
}

function surChoix(nom: string): void {
  window.clearTimeout(attente)
  if (auClavier) attente = window.setTimeout(() => void envoyer({ choix: nom }), DELAI_CLAVIER_MS)
  else void envoyer({ choix: nom })
}

const listeDe = (nom: string): HTMLSelectElement | null => formulaire.value?.querySelector<HTMLSelectElement>(`select[name="${nom}"]`) ?? null

onMounted(() => {
  if (dernierChoix.value !== null) {
    listeDe(dernierChoix.value)?.focus({ preventScroll: true })
    dernierChoix.value = null
    return
  }
  // Un choix fait avant que la page ne soit active : il s'applique maintenant.
  if (props.listes.some(({ nom, actuel }) => (listeDe(nom)?.value ?? '') !== (actuel ?? ''))) void envoyer({ remplacer: true })
})
onBeforeUnmount(() => window.clearTimeout(attente))
</script>

<template>
  <form ref="formulaire" method="get" :action="action" autocomplete="off" class="flex flex-wrap items-center gap-x-3 gap-y-1 md:gap-x-4" @submit.prevent="envoyer()">
    <p :id="idAide" class="sr-only">
      {{ TEXTE_AIDE }}
    </p>
    <input v-for="(valeur, nom) in gardes" :key="nom" type="hidden" :name="nom" :value="valeur">
    <span :class="classeTexte" class="text-encre">{{ debut }}</span>
    <span v-for="liste in listes" :key="liste.nom" class="relative inline-flex max-w-full min-w-0 items-center">
      <label :for="`filtre-${liste.nom}`" class="sr-only">{{ liste.label }}</label>
      <select
        :id="`filtre-${liste.nom}`"
        :name="liste.nom"
        :aria-describedby="idAide"
        :class="classeTexte"
        class="min-h-(--cible-tactile) max-w-full cursor-pointer appearance-none truncate rounded-none border-0 border-b-2 border-encre bg-transparent pr-7 text-accent-texte [field-sizing:content] hover:border-accent md:min-h-(--hauteur-controle)"
        @keydown="noterClavier(true)"
        @pointerdown="noterClavier(false)"
        @change="surChoix(liste.nom)"
      >
        <option value="" :selected="liste.actuel === undefined">
          {{ liste.defaut }}
        </option>
        <option v-for="option in optionsAffichees(liste)" :key="option.valeur" :value="option.valeur" :selected="option.valeur === liste.actuel" :disabled="option.nombre === 0 && option.valeur !== liste.actuel">
          {{ option.retrait ? RETRAIT_VILLE : '' }}{{ option.libelle }}
        </option>
      </select>
      <UIcon name="i-ph-caret-down" class="pointer-events-none absolute right-0.5 size-5 text-encre" aria-hidden="true" />
    </span>
    <slot />
    <BsButton type="submit" class="[@media(scripting:enabled)]:hidden!">
      {{ libelleAction }}
    </BsButton>
  </form>
</template>
