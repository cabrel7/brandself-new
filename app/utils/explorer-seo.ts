// Explorer v1 : métadonnées, fil d'Ariane et JSON-LD des pages d'annuaire. Fonctions pures, sans Vue.
// Le JSON-LD est construit à partir des MÊMES tableaux que le rendu (vitrines affichées, fil visible) : aucune
// divergence possible. Jamais de aggregateRating, de review ni de Product (aucun avis réel, aucune vente).

import type { CarteVitrineDTO, ElementFilDTO } from '#shared/dto/explorer'
import { EXPLORER_CHEMIN, EXPLORER_PAR_PAGE, cheminCategorie, cheminLieu } from '#shared/explorer'
import { MARQUE } from '#shared/brand'
import { normaliserChemin, tronquerDescription, urlAbsolue, urlCanonique, NOINDEX_DEMO, SEO_DESCRIPTION_MAX } from '#shared/seo'
import type { DirectiveRobots } from '#shared/seo'
import { libellePaysVitrine, nettoyerJsonLd } from './seo-schema'

export type TypePageExplorer = 'accueil' | 'categorie' | 'pays' | 'ville' | 'recherche' | 'professionnels' | 'services' | 'realisations' | 'domaines'

export const LIBELLE_EXPLORER = 'Explorer'
const NOINDEX: DirectiveRobots = 'noindex, follow'

/** Complément « au Cameroun », « en France »… selon le pays (le code de la liste des pays gérés). */
const PREPOSITIONS_PAYS: Readonly<Record<string, string>> = {
  CM: 'au', SN: 'au', CI: 'en', GA: 'au', CG: 'au', CD: 'en', BJ: 'au', TG: 'au', BF: 'au', ML: 'au', NE: 'au',
  TD: 'au', CF: 'en', GN: 'en', MG: 'à', RW: 'au', BI: 'au', DJ: 'à', KM: 'aux', FR: 'en', BE: 'en', CH: 'en',
  CA: 'au', LU: 'au', MA: 'au', TN: 'en', DZ: 'en', US: 'aux', GB: 'au', DE: 'en',
}

/** « au Cameroun » ; `null` si le pays n'est pas dans la liste (jamais de code brut affiché). */
export function localisationPays(code: string): string | null {
  const libelle = libellePaysVitrine(code)
  if (libelle === undefined) return null
  const preposition = PREPOSITIONS_PAYS[code.trim().toUpperCase()] ?? 'en'
  return `${preposition} ${libelle}`
}

/** « 1 vitrine » / « 12 vitrines ». */
export function libelleNombreVitrines(total: number): string {
  return `${total} ${total > 1 ? 'vitrines' : 'vitrine'}`
}

/** « 1 professionnel » / « 12 professionnels ». */
export function libelleNombreProfessionnels(total: number): string {
  return `${total} ${total > 1 ? 'professionnels' : 'professionnel'}`
}

/** « 1 service » / « 12 services ». */
export function libelleNombreServices(total: number): string {
  return `${total} ${total > 1 ? 'services' : 'service'}`
}

/** « 1 réalisation » / « 12 réalisations ». */
export function libelleNombreRealisations(total: number): string {
  return `${total} ${total > 1 ? 'réalisations' : 'réalisation'}`
}

export interface ParamsMetasExplorer {
  siteUrl: string
  /** Chemin réel de la page (`useRoute().path`) : la canonique en est dérivée, sans paramètres. */
  chemin: string
  type: TypePageExplorer
  /** Libellé de la catégorie ou du lieu (`titre` du DTO) ; terme cherché pour la recherche. */
  libelle: string
  /** Code pays (lieux). */
  pays?: string
  description: string | null
  total: number
  page: number
  indexable: boolean
  /** Le serveur a constaté qu'une vitrine de démonstration (`demo-…`) existe : aucune page d'Explorer n'est alors indexée ni suivie. */
  demo?: boolean
}

export interface MetasExplorer {
  titre: string
  description: string
  canonique: string
  /** `null` : indexable, la configuration du site décide. */
  robots: DirectiveRobots | null
}

function titreDeLaPage(p: ParamsMetasExplorer): string {
  const suffixe = ` | ${MARQUE.nom}`
  switch (p.type) {
    case 'accueil': return `${LIBELLE_EXPLORER} : trouvez le bon professionnel${suffixe}`
    case 'recherche': return `Recherche : ${p.libelle}${suffixe}`
    case 'professionnels': return `Les professionnels${suffixe}`
    case 'services': return `Services et prix de départ${suffixe}`
    case 'realisations': return `Réalisations de professionnels${suffixe}`
    case 'domaines': return `${p.libelle} : trouvez un professionnel${suffixe}`
    case 'categorie': return `${p.libelle} : professionnels${suffixe}`
    case 'pays': {
      const lieu = localisationPays(p.pays ?? '')
      return lieu ? `Professionnels ${lieu}${suffixe}` : `${p.libelle} : professionnels${suffixe}`
    }
    case 'ville': {
      const paysLibelle = libellePaysVitrine(p.pays)
      return `Professionnels à ${p.libelle}${paysLibelle ? ` (${paysLibelle})` : ''}${suffixe}`
    }
  }
}

function descriptionDeLaPage(p: ParamsMetasExplorer): string {
  if (p.type === 'accueil') {
    return tronquerDescription('Décrivez votre besoin, parcourez les domaines et les lieux : Explorer vous mène à la bonne vitrine.')
  }
  if (p.type === 'recherche') {
    return tronquerDescription(`Professionnels et vitrines correspondant à « ${p.libelle} » sur ${MARQUE.nom}.`)
  }
  const base = p.description?.trim() || `Les professionnels de ${p.libelle} présents sur ${MARQUE.nom}.`
  // Rien à compter : la description (et l'aperçu de partage) ne dit jamais « 0 vitrine à découvrir ».
  if (p.total === 0) return tronquerDescription(base, SEO_DESCRIPTION_MAX)
  const compte = p.type === 'services' ? libelleNombreServices(p.total) : p.type === 'realisations' ? libelleNombreRealisations(p.total) : libelleNombreVitrines(p.total)
  const compteur = `${compte} à découvrir.`
  // Le nombre réel reste entier : c'est le texte qu'on raccourcit.
  return `${tronquerDescription(base, SEO_DESCRIPTION_MAX - compteur.length - 1)} ${compteur}`
}

/**
 * Une page de liste n'est indexable que page 1, avec assez de vitrines (`indexable` du DTO) ; jamais une recherche.
 * Tant qu'une vitrine de démonstration existe (`demo`), aucune page n'est indexée ni suivie : ses listes montrent de fausses vitrines.
 * La directive vient de la page et non d'un middleware : le module robots écrase l'en-tête posé en amont (constaté en production).
 */
export function directiveRobotsExplorer(p: Pick<ParamsMetasExplorer, 'type' | 'page' | 'indexable' | 'demo'>): DirectiveRobots | null {
  if (p.demo === true) return NOINDEX_DEMO
  if (p.type === 'recherche' || p.page >= 2 || !p.indexable) return NOINDEX
  return null
}

export function construireMetasExplorer(p: ParamsMetasExplorer): MetasExplorer {
  const suffixePage = p.page >= 2 ? ` (page ${p.page})` : ''
  const titre = titreDeLaPage(p)
  return {
    titre: suffixePage ? titre.replace(` | ${MARQUE.nom}`, `${suffixePage} | ${MARQUE.nom}`) : titre,
    description: descriptionDeLaPage(p),
    canonique: urlCanonique(p.siteUrl, p.chemin),
    robots: directiveRobotsExplorer(p),
  }
}

export interface ElementFilExplorer {
  libelle: string
  chemin: string
  courant: boolean
}

function cheminElementFil(type: TypePageExplorer, index: number, fil: readonly ElementFilDTO[]): string | null {
  const element = fil[index]
  if (!element) return null
  if (type === 'categorie') return cheminCategorie(element.slug)
  if (type === 'pays' || type === 'ville') {
    if (index === 0) return cheminLieu(element.slug)
    const pays = fil[0]
    return pays ? cheminLieu(pays.slug, element.slug) : null
  }
  return null
}

/**
 * Fil d'Ariane visible ET JSON-LD : Explorer, puis le fil du serveur, puis la page courante (ajoutée si le serveur
 * ne l'a pas déjà donnée en dernier).
 */
export function construireFilExplorer(params: {
  type: TypePageExplorer
  fil: readonly ElementFilDTO[]
  titre: string
  chemin: string
}): ElementFilExplorer[] {
  const courant = normaliserChemin(params.chemin)
  const elements: ElementFilExplorer[] = [{ libelle: LIBELLE_EXPLORER, chemin: EXPLORER_CHEMIN, courant: courant === EXPLORER_CHEMIN }]
  let courantPresent = courant === EXPLORER_CHEMIN
  params.fil.forEach((element, index) => {
    const chemin = cheminElementFil(params.type, index, params.fil)
    if (chemin === null) return
    const estCourant = normaliserChemin(chemin) === courant
    if (estCourant) courantPresent = true
    elements.push({ libelle: element.libelle, chemin, courant: estCourant })
  })
  if (!courantPresent) elements.push({ libelle: params.titre, chemin: courant, courant: true })
  return elements
}

export interface ParamsGrapheExplorer {
  siteUrl: string
  chemin: string
  titre: string
  description: string
  /** Les vitrines AFFICHÉES sur la page (jamais plus). */
  vitrines: readonly CarteVitrineDTO[]
  /** Page qui liste autre chose que des vitrines (les domaines) : ces liens remplacent `vitrines` dans la liste. */
  liens?: readonly { libelle: string, href: string }[]
  page: number
  fil: readonly ElementFilExplorer[]
}

/** CollectionPage + ItemList (page affichée seulement) + BreadcrumbList. */
export function construireGrapheExplorer(p: ParamsGrapheExplorer): object[] {
  const url = urlCanonique(p.siteUrl, p.chemin)
  const decalage = (p.page - 1) * EXPLORER_PAR_PAGE
  const liens = p.liens ?? p.vitrines.map((vitrine) => ({ libelle: vitrine.nomAffiche, href: `/${vitrine.username}` }))
  const liste = {
    '@type': 'ItemList',
    numberOfItems: liens.length,
    itemListElement: liens.map((lien, index) => ({
      '@type': 'ListItem',
      position: decalage + index + 1,
      url: urlAbsolue(p.siteUrl, lien.href),
      name: lien.libelle,
    })),
  }
  const page = nettoyerJsonLd({
    '@type': 'CollectionPage',
    '@id': `${url}#page`,
    url,
    name: p.titre,
    description: p.description,
    inLanguage: 'fr',
    mainEntity: liste,
  })
  const filJsonLd = nettoyerJsonLd({
    '@type': 'BreadcrumbList',
    '@id': `${url}#fil`,
    itemListElement: p.fil.map((element, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: element.libelle,
      item: urlAbsolue(p.siteUrl, element.chemin),
    })),
  })
  return [page, filJsonLd]
}
