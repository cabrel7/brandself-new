import { z } from 'zod'
import {
  EXPLORER_LIEU_PARTOUT,
  EXPLORER_PAGES_MAX,
  EXPLORER_TRANCHES,
  EXPLORER_TRIS_PROFESSIONNELS,
  EXPLORER_TRIS_SERVICES,
  EXPLORER_RECHERCHE_MAX,
  EXPLORER_RECHERCHE_MIN,
  EXPLORER_SLUG_FORMAT,
  EXPLORER_SLUG_LONGUEUR_MAX,
} from '../explorer'

const MOTIF_MIN = 5
const MOTIF_MAX = 500
const LIBELLE_MIN = 2
const LIBELLE_MAX = 80
const DESCRIPTION_MAX = 600
const TERME_MAX = 80
const NIVEAU_DOMAINE = 1
const NIVEAU_METIER = 3

// Aucun `.trim()` : un slug mal formé est un 404 net, jamais une seconde URL (`%20cardiologue`) pour la même page.
export const schemaSlugExplorer = z
  .string()
  .min(1)
  .max(EXPLORER_SLUG_LONGUEUR_MAX)
  .regex(EXPLORER_SLUG_FORMAT, 'minuscules, chiffres et tirets uniquement')

/** Code pays ISO 3166-1 alpha-2, en minuscules dans les URL. */
export const schemaPaysExplorer = z
  .string()
  .toLowerCase()
  .regex(/^[a-z]{2}$/, 'code pays à deux lettres')

const schemaPage = z.coerce.number().int().min(1).max(EXPLORER_PAGES_MAX)

/** Paramètres de page d'une liste (`?page=`). Défaut : 1. */
export const schemaPageExplorerQuery = z.object({
  page: schemaPage.default(1),
})

const OCTET_NUL = '\u0000'

/** Terme cherché : de 2 à 80 caractères après rognage, sans octet nul (PostgreSQL refuse un texte qui en contient). */
const schemaTerme = z
  .string()
  .trim()
  .min(EXPLORER_RECHERCHE_MIN)
  .max(EXPLORER_RECHERCHE_MAX)
  .refine((valeur) => !valeur.includes(OCTET_NUL), 'octet nul interdit')

/**
 * Filtres communs aux services, aux professionnels et aux réalisations. Tous facultatifs et cumulables ; mal formé = 422, inconnu = liste vide.
 * `domaine` : slug d'un domaine (niveau 1), pas d'une catégorie ni d'un métier. `ville` : slug d'une ville d'Explorer ; à envoyer avec son `pays`
 * (sans lui, toutes les villes de ce slug sont retenues).
 */
const filtresListe = {
  domaine: schemaSlugExplorer.optional(),
  pays: schemaPaysExplorer.optional(),
  ville: schemaSlugExplorer.optional(),
}

/**
 * Liste des professionnels : `?domaine=&pays=&ville=&q=&tri=nom|metier|ville|domaine&page=`.
 * `q` : chaque mot doit figurer dans le nom ou le métier affiché (féminin et pluriel confondus). Sans terme, ne pas envoyer `q` (vide = 422).
 */
export const schemaProfessionnelsExplorerQuery = z.object({
  ...filtresListe,
  q: schemaTerme.optional(),
  tri: z.enum(EXPLORER_TRIS_PROFESSIONNELS).default('nom'),
  page: schemaPage.default(1),
})
export type ProfessionnelsExplorerQuery = z.infer<typeof schemaProfessionnelsExplorerQuery>

/** Liste des services : `?domaine=&pays=&ville=&tranche=…&tri=prix-asc|prix-desc|recents&page=`. */
export const schemaServicesExplorerQuery = z.object({
  ...filtresListe,
  tranche: z.enum(EXPLORER_TRANCHES).optional(),
  tri: z.enum(EXPLORER_TRIS_SERVICES).default('recents'),
  page: schemaPage.default(1),
})
export type ServicesExplorerQuery = z.infer<typeof schemaServicesExplorerQuery>

/** Liste des réalisations : `?domaine=&pays=&ville=&page=`. */
export const schemaRealisationsExplorerQuery = z.object({ ...filtresListe, page: schemaPage.default(1) })
export type RealisationsExplorerQuery = z.infer<typeof schemaRealisationsExplorerQuery>

export const schemaCategorieParam = z.object({ slug: schemaSlugExplorer })
export const schemaLieuParam = z.object({ pays: schemaPaysExplorer, ville: schemaSlugExplorer.optional() })

/**
 * Recherche : `q` rognée de 2 à 80 caractères ; filtres facultatifs. Sans `pays` ni `ville`, un lieu écrit dans `q` devient un filtre
 * (`RechercheDTO.filtresDetectes`). Pour le retirer : renvoyer la MÊME `q` avec `lieu=partout` ; pour le changer : `pays` et `ville`, qui l'emportent.
 */
export const schemaRechercheExplorerQuery = z.object({
  q: schemaTerme,
  categorie: schemaSlugExplorer.optional(),
  pays: schemaPaysExplorer.optional(),
  ville: schemaSlugExplorer.optional(),
  lieu: z.literal(EXPLORER_LIEU_PARTOUT).optional(),
  page: schemaPage.default(1),
})
export type RechercheExplorerQuery = z.infer<typeof schemaRechercheExplorerQuery>

/** Studio : le professionnel choisit d'apparaître ou non. */
export const schemaStudioExplorerPut = z.object({ actif: z.boolean() }).strict()
export const schemaStudioMetierPut = z.object({ metierId: z.string().trim().min(1).max(64) }).strict()
export const schemaStudioMetiersQuery = z.object({ q: z.string().trim().max(TERME_MAX).default('') }).strict()
/** Studio : « j'ai vu l'avis » (corps vide : on ne reçoit aucune donnée). */
export const schemaStudioAvisVu = z.object({}).strict()

/** Administration : exclure ou rétablir une vitrine, avec un motif. */
export const schemaAdminExclusion = z.object({ motif: z.string().trim().min(MOTIF_MIN).max(MOTIF_MAX) }).strict()

/** Administration : taxonomie. Le niveau 1 n'a pas de parent ; les autres en ont un. */
export const schemaAdminCategorie = z
  .object({
    slug: schemaSlugExplorer,
    libelle: z.string().trim().min(LIBELLE_MIN).max(LIBELLE_MAX),
    description: z.string().trim().max(DESCRIPTION_MAX).nullable().default(null),
    niveau: z.number().int().min(NIVEAU_DOMAINE).max(NIVEAU_METIER),
    parentId: z.string().trim().min(1).max(64).nullable(),
    ordre: z.number().int().min(0).default(0),
    actif: z.boolean().default(true),
  })
  .strict()
  .refine((valeur) => (valeur.niveau === NIVEAU_DOMAINE) === (valeur.parentId === null), {
    message: 'un domaine n’a pas de parent, les autres niveaux en ont un',
    path: ['parentId'],
  })
export const schemaAdminCategoriePatch = z
  .object({
    libelle: z.string().trim().min(LIBELLE_MIN).max(LIBELLE_MAX),
    description: z.string().trim().max(DESCRIPTION_MAX).nullable(),
    ordre: z.number().int().min(0),
    actif: z.boolean(),
  })
  .partial()
  .strict()

export const schemaAdminSynonyme = z
  .object({ categorieId: z.string().trim().min(1).max(64), terme: z.string().trim().min(LIBELLE_MIN).max(LIBELLE_MAX) })
  .strict()

export const schemaAdminVille = z
  .object({
    paysCode: schemaPaysExplorer,
    slug: schemaSlugExplorer,
    libelle: z.string().trim().min(LIBELLE_MIN).max(LIBELLE_MAX),
    actif: z.boolean().default(true),
  })
  .strict()

/** Administration : lancement de la campagne de prévenance. `aBlanc` ne planifie aucun e-mail. */
export const schemaAdminPrevenance = z.object({ aBlanc: z.boolean().default(true) }).strict()
