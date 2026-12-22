// Barre du haut d'Explorer : visiteur ou connecté ? L'état se lit APRÈS l'hydratation, côté navigateur seulement : le HTML
// rendu serveur est mis en cache (microcache nginx) et servi à tout le monde, il ne doit jamais dépendre de la session.
import { onMounted, ref } from 'vue'

export function useExplorerConnecte() {
  const { loggedIn, user } = useUserSession()
  const connecte = ref(false)
  const initiale = ref('')

  onMounted(() => {
    connecte.value = loggedIn.value
    const nom = user.value?.name?.trim() ?? ''
    initiale.value = nom.charAt(0).toUpperCase()
  })

  return { connecte, initiale }
}
