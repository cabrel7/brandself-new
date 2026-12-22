// Explorer : taxonomie fixe des 13 domaines, présentée par BESOIN (carte pastel). Table unique : icône, teinte, phrase de
// besoin et sous-texte de chaque domaine. Les slugs et libellés sont ceux de la migration 0039 (niveau 1).
// L'API ne renvoie que les domaines qui ont au moins une vitrine : les cartes s'affichent toujours, l'API n'apporte que le nombre.

import type { EnfantExplorerDTO } from '#shared/dto/explorer'
import { EXPLORER_CHEMIN, cheminCategorie } from '#shared/explorer'

export type TeinteExplorer = 'bleu' | 'vert' | 'ambre' | 'violet' | 'rose' | 'peche'

export interface BesoinExplorer {
  slug: string
  /** Libellé du domaine tel qu'en base : sert de terme de recherche quand la page du domaine n'existe pas encore. */
  domaine: string
  besoin: string
  details: string
  /** Libellés de la taxonomie (métiers, parfois la catégorie) montrés dans l'aperçu du domaine : 1 à 5, jamais inventés. */
  metiers: readonly string[]
  icone: string
  teinte: TeinteExplorer
}

export const BESOINS_EXPLORER: readonly BesoinExplorer[] = [
  { slug: 'technologie-numerique', domaine: 'Technologie et numérique', besoin: 'Créer un produit digital', details: 'Développement, applications, données', metiers: ['Développeur web', 'Développement web et logiciel'], icone: 'i-ph-laptop', teinte: 'bleu' },
  { slug: 'creation-design-communication', domaine: 'Création, design et communication', besoin: 'Construire une marque', details: 'Design, communication, contenus', metiers: ['Graphiste', 'Community manager', 'Design graphique', 'Communication digitale'], icone: 'i-ph-palette', teinte: 'vert' },
  { slug: 'conseil-management', domaine: 'Conseil et management', besoin: 'Développer mon activité', details: 'Conseil, stratégie, gestion', metiers: ['Consultant', 'Conseil en entreprise'], icone: 'i-ph-chart-line-up', teinte: 'peche' },
  { slug: 'formation-enseignement', domaine: 'Formation et enseignement', besoin: 'Apprendre et progresser', details: 'Formation, enseignement, tutorat', metiers: ['Formateur', 'Enseignant particulier', 'Traducteur'], icone: 'i-ph-graduation-cap', teinte: 'violet' },
  { slug: 'sante', domaine: 'Santé', besoin: 'Prendre soin de moi', details: 'Médecins, soins, santé', metiers: ['Médecin généraliste', 'Cardiologue', 'Dentiste', 'Psychologue', 'Kinésithérapeute'], icone: 'i-ph-heartbeat', teinte: 'vert' },
  { slug: 'batiment-architecture-immobilier', domaine: 'Bâtiment, architecture et immobilier', besoin: 'Aménager mon lieu', details: 'Architecture, bâtiment, immobilier', metiers: ['Architecte', 'Agent immobilier', 'Plombier', 'Électricien', 'Maçon'], icone: 'i-ph-house-line', teinte: 'peche' },
  { slug: 'bien-etre-beaute', domaine: 'Bien-être et beauté', besoin: 'Me sentir bien', details: 'Bien-être, beauté, détente', metiers: ['Nutritionniste', 'Esthéticienne', 'Coiffeur'], icone: 'i-ph-flower-lotus', teinte: 'rose' },
  { slug: 'droit-justice', domaine: 'Droit et justice', besoin: 'Faire valoir mes droits', details: 'Avocats, juristes, notaires', metiers: ['Avocat', 'Notaire', 'Huissier de justice'], icone: 'i-ph-scales', teinte: 'bleu' },
  { slug: 'finance-comptabilite', domaine: 'Finance et comptabilité', besoin: 'Gérer mes finances', details: 'Comptabilité, fiscalité, gestion', metiers: ['Expert-comptable', 'Comptabilité'], icone: 'i-ph-coins', teinte: 'ambre' },
  { slug: 'coaching-developpement-personnel', domaine: 'Coaching et développement personnel', besoin: 'Me réaliser', details: 'Coaching, développement personnel', metiers: ['Coach professionnel', 'Coach de vie'], icone: 'i-ph-target', teinte: 'violet' },
  { slug: 'photo-video-evenementiel', domaine: 'Photo, vidéo et événementiel', besoin: 'Immortaliser un moment', details: 'Photo, vidéo, événements', metiers: ['Photographe', 'Wedding planner', 'Événementiel'], icone: 'i-ph-camera', teinte: 'rose' },
  { slug: 'artisanat-services-domicile', domaine: 'Artisanat et services à domicile', besoin: 'Faire réaliser un travail', details: 'Artisans, services à domicile', metiers: ['Menuisier', 'Mécanicien', 'Réparation et entretien'], icone: 'i-ph-hammer', teinte: 'ambre' },
  { slug: 'mode-couture', domaine: 'Mode et couture', besoin: 'Soigner mon allure', details: 'Mode, couture, sur mesure', metiers: ['Styliste', 'Couturier'], icone: 'i-ph-t-shirt', teinte: 'violet' },
]

/** Domaine inconnu de la table (ajouté en base plus tard) : une carte sobre plutôt qu'un domaine invisible. */
const BESOIN_PAR_DEFAUT = { icone: 'i-ph-squares-four', teinte: 'peche' } as const satisfies Pick<BesoinExplorer, 'icone' | 'teinte'>

export interface CarteBesoin {
  slug: string
  besoin: string
  details: string
  metiers: readonly string[]
  icone: string
  teinte: TeinteExplorer
  href: string
  /** Seulement quand il est supérieur à zéro : jamais de compteur à 0. */
  nombre?: number
}

/** Recherche d'un métier ou d'un domaine sans vitrine : la page du domaine répondrait 404, la recherche a un état vide soigné. */
export function hrefRechercheTerme(terme: string): string {
  return `${EXPLORER_CHEMIN}/recherche?${new URLSearchParams({ q: terme }).toString()}`
}

/** Fusionne la table fixe et les domaines non vides de l'API (nombre, libellé). La liste de l'API peut être vide. */
export function construireCartesBesoins(domaines: readonly EnfantExplorerDTO[]): CarteBesoin[] {
  const apiParSlug = new Map(domaines.map((domaine) => [domaine.slug, domaine]))
  const cartes = BESOINS_EXPLORER.map((entree): CarteBesoin => {
    const api = apiParSlug.get(entree.slug)
    const present = api !== undefined && api.nombre > 0
    return {
      slug: entree.slug,
      besoin: entree.besoin,
      details: entree.details,
      metiers: entree.metiers,
      icone: entree.icone,
      teinte: entree.teinte,
      href: present ? cheminCategorie(entree.slug) : hrefRechercheTerme(api?.libelle ?? entree.domaine),
      nombre: present ? api.nombre : undefined,
    }
  })
  const connus = new Set(BESOINS_EXPLORER.map((entree) => entree.slug))
  const inconnus = domaines
    .filter((domaine) => !connus.has(domaine.slug) && domaine.nombre > 0)
    .map((domaine): CarteBesoin => ({
      slug: domaine.slug,
      besoin: domaine.libelle,
      details: '',
      metiers: [],
      ...BESOIN_PAR_DEFAUT,
      href: cheminCategorie(domaine.slug),
      nombre: domaine.nombre,
    }))
  return [...cartes, ...inconnus]
}

/** Métiers du bandeau défilant de l'accueil (libellés de la taxonomie, niveau 3) : ils annoncent l'étendue, ne promettent rien. */
export const METIERS_BANDEAU: readonly string[] = [
  'Avocat', 'Kinésithérapeute', 'Développeur web', 'Couturier', 'Architecte', 'Photographe', 'Coach professionnel',
  'Esthéticienne', 'Électricien', 'Notaire', 'Menuisier', 'Cardiologue',
]
