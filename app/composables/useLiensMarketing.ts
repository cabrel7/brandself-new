import { ROUTE_CONNEXION } from '~/data/landing'

/**
 * Liens de l'en-tête et du pied de page communs à la page d'accueil et à /tarifs. Sur la page d'accueil, les ancres
 * restent des ancres (défilement sur place), sauf « Tarifs » qui mène TOUJOURS à la page /tarifs (jamais à une ancre).
 * Ailleurs, les ancres mènent à la page d'accueil (`/#trouve`) ; « Créer ma vitrine » vise le champ d'adresse du hero
 * (`#adresse`) sur l'accueil, et la connexion ailleurs, le champ d'adresse n'existant que sur l'accueil.
 */
const ROUTE_ACCUEIL = '/'
const ROUTE_TARIFS = '/tarifs'
const ANCRE_TARIFS = '#tarifs'
const ANCRE_CREER = '#adresse'

export function useLiensMarketing() {
  const route = useRoute()
  const surAccueil = computed(() => route.path === ROUTE_ACCUEIL)

  function lienNav(ancre: string): string {
    if (ancre === ANCRE_TARIFS) return ROUTE_TARIFS
    if (surAccueil.value) return ancre
    return `${ROUTE_ACCUEIL}${ancre}`
  }

  const lienCreer = computed(() => (surAccueil.value ? ANCRE_CREER : ROUTE_CONNEXION))
  /** Logo et lien d'évitement : haut de la page courante (accueil), sinon retour à l'accueil. */
  const lienLogo = computed(() => (surAccueil.value ? '#haut' : ROUTE_ACCUEIL))

  return { surAccueil, lienNav, lienCreer, lienLogo }
}
