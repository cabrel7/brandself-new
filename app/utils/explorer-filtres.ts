// Explorer : filtres communs aux listes (services, professionnels, réalisations). Les choix et leurs nombres viennent des facettes de l'API : un choix à 0
// est une impasse, l'interface le désactive. Fonctions pures, sans Vue.
import type { FacettesExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_SLUG_FORMAT } from '#shared/explorer'
import { localisationPays } from './explorer-seo'

export interface ChoixFiltre {
  valeur: string
  libelle: string
  nombre: number
}

export interface ChoixLieu extends ChoixFiltre {
  /** Vrai pour une ville (rangée sous son pays). */
  ville: boolean
}

export interface ChoixListe {
  domaines: ChoixFiltre[]
  lieux: ChoixLieu[]
}

export interface FiltresListeExplorer {
  domaine?: string
  /** `cm` (pays) ou `cm-douala` (ville) : une seule valeur, donc un seul choix à faire. */
  lieu?: string
}

/** Une liste native de la phrase « Je cherche… ». */
export interface ListePhrase {
  nom: string
  label: string
  /** Texte du choix vide : « partout », « tous les domaines ». */
  defaut: string
  actuel: string | undefined
  options: Array<ChoixFiltre & { retrait?: boolean }>
}

const FORMAT_LIEU = /^[a-z]{2}(?:-|$)/
const LONGUEUR_CODE_PAYS = 2

export function valeurLieu(pays: string, ville?: string | null): string {
  return ville ? `${pays.toLowerCase()}-${ville}` : pays.toLowerCase()
}

/** Paramètres de l'API pour un lieu d'adresse ; `null` si ce n'est pas un lieu (« douala », sans son pays). */
export function paramsLieu(lieu: string | undefined): { pays?: string, ville?: string } | null {
  if (lieu === undefined) return {}
  if (!FORMAT_LIEU.test(lieu) || !EXPLORER_SLUG_FORMAT.test(lieu)) return null
  const pays = lieu.slice(0, LONGUEUR_CODE_PAYS)
  return lieu.length === LONGUEUR_CODE_PAYS ? { pays } : { pays, ville: lieu.slice(LONGUEUR_CODE_PAYS + 1) }
}

/** Lieu lu dans l'adresse : une valeur qui n'est pas un lieu est ignorée, jamais transmise à l'API. */
export function lieuValide(lieu: string | undefined): string | undefined {
  return paramsLieu(lieu) === null ? undefined : lieu
}

/** Domaines dans l'ordre de l'API ; chaque pays est suivi de ses villes. */
export function choixDepuisFacettes(facettes: FacettesExplorerDTO): ChoixListe {
  return {
    domaines: facettes.domaines.map(({ slug, libelle, nombre }) => ({ valeur: slug, libelle, nombre })),
    lieux: facettes.lieux.filter((lieu) => lieu.ville === null).flatMap((pays) => [
      { valeur: valeurLieu(pays.pays), libelle: pays.libelle, nombre: pays.nombre, ville: false },
      ...facettes.lieux.filter((lieu) => lieu.ville !== null && lieu.pays === pays.pays)
        .map((lieu) => ({ valeur: valeurLieu(lieu.pays, lieu.ville), libelle: lieu.libelle, nombre: lieu.nombre, ville: true })),
    ]),
  }
}

/** « à Douala », « au Cameroun » ; `null` si le lieu n'est pas dans les choix. */
export function formuleLieu(choix: readonly ChoixLieu[], lieu: string | undefined): string | null {
  const trouve = lieu === undefined ? undefined : choix.find((c) => c.valeur === lieu)
  if (!trouve) return null
  return trouve.ville ? `à ${trouve.libelle}` : (localisationPays(trouve.valeur) ?? trouve.libelle)
}

/** Titre d'une liste filtrée : « Santé à Douala », « Les services au Cameroun », « Mode et couture ». */
export function titreFiltre(filtres: FiltresListeExplorer, choix: ChoixListe, sansDomaine: string): string {
  const domaine = choix.domaines.find((c) => c.valeur === filtres.domaine)?.libelle ?? sansDomaine
  return [domaine, formuleLieu(choix.lieux, filtres.lieu)].filter(Boolean).join(' ')
}

/** Les deux premières listes de la phrase : le domaine et le lieu. */
export function listesDomaineEtLieu(choix: ChoixListe, filtres: FiltresListeExplorer): ListePhrase[] {
  return [
    { nom: 'domaine', label: 'Domaine', defaut: 'tous les domaines', actuel: filtres.domaine, options: choix.domaines },
    { nom: 'lieu', label: 'Ville ou pays', defaut: 'partout', actuel: filtres.lieu, options: choix.lieux.map(({ ville, ...lieu }) => ({ ...lieu, retrait: ville })) },
  ]
}

/**
 * Choix montrés par une liste. Une valeur d'adresse absente des choix (domaine inconnu, ou choix non reçus parce que l'API a échoué) y est ajoutée en tête : le
 * filtre en cours se voit, se change, et n'est jamais effacé à l'insu de la personne.
 */
export function optionsAffichees({ actuel, options }: Pick<ListePhrase, 'actuel' | 'options'>): ListePhrase['options'] {
  if (actuel === undefined || options.some(({ valeur }) => valeur === actuel)) return options
  return [{ valeur: actuel, libelle: actuel.replaceAll('-', ' '), nombre: 0 }, ...options]
}

/** Filtres retirables du domaine et du lieu : l'adresse de la même liste sans ce filtre. */
export function filtresRetirables<T extends FiltresListeExplorer>(filtres: T, choix: ChoixListe, href: (filtres: T) => string): Array<{ libelle: string, href: string }> {
  const libelle = (liste: readonly ChoixFiltre[], valeur: string): string => liste.find((c) => c.valeur === valeur)?.libelle ?? valeur.replaceAll('-', ' ')
  return [
    ...(filtres.domaine ? [{ libelle: libelle(choix.domaines, filtres.domaine), href: href({ ...filtres, domaine: undefined }) }] : []),
    ...(filtres.lieu ? [{ libelle: formuleLieu(choix.lieux, filtres.lieu) ?? filtres.lieu, href: href({ ...filtres, lieu: undefined }) }] : []),
  ]
}

/** Clé stable d'un service ou d'une réalisation dans une liste. */
export function cleDeVitrine(element: { slug: string, vitrine: { username: string } }): string {
  return `${element.vitrine.username}/${element.slug}`
}
