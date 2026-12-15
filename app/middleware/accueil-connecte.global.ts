// Un utilisateur déjà connecté qui ouvre la page d'accueil de jesuis.pro est dirigé vers son studio : la landing s'adresse
// à ceux qui n'ont pas encore de vitrine. Seule `/` est concernée (les tarifs, les vitrines publiques et les pages légales
// restent lisibles par tous) ; l'hôte d'administration a son propre routage (`hote.global.ts`).
// Les robots n'ont pas de session : ils voient toujours la landing (aucun effet sur l'indexation).
const CHEMIN_ACCUEIL = '/'
const CHEMIN_STUDIO = '/studio'

export default defineNuxtRouteMiddleware((to) => {
  if (to.path !== CHEMIN_ACCUEIL || useHoteAdmin()) return
  const { loggedIn } = useUserSession()
  if (loggedIn.value) return navigateTo(CHEMIN_STUDIO, { replace: true })
})
