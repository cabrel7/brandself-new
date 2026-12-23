// Explorer v5 : « Explorer par besoin » et « Sélections » = configuration éditoriale (shared/explorer-besoins.ts) + comptage des vitrines visibles.
// Les nombres viennent des compteurs en cache (même source que les domaines de l'accueil) : une catégorie inactive ou inconnue compte pour zéro, et
// un besoin ou une sélection sans vitrine n'est pas exposé.
import { and, eq, inArray } from 'drizzle-orm'
import { EXPLORER_BESOINS, EXPLORER_SELECTIONS } from '../../../shared/explorer-besoins'
import type { BesoinExplorerDTO, ElementFilDTO, SelectionExplorerDTO } from '../../../shared/dto/explorer'
import { explorerCategories } from '../../../shared/db/schema'
import { db } from '../../utils/db'
import { compteurDe } from './compteurs'
import type { Compteurs } from './compteurs'

export interface EditorialExplorer {
  besoins: BesoinExplorerDTO[]
  selections: SelectionExplorerDTO[]
}

export async function lireEditorial(compteurs: Compteurs): Promise<EditorialExplorer> {
  const slugs = [...new Set([...EXPLORER_BESOINS.flatMap((b) => b.categories), ...EXPLORER_SELECTIONS.flatMap((s) => s.metiers)])]
  const lignes = await db
    .select({ id: explorerCategories.id, slug: explorerCategories.slug, libelle: explorerCategories.libelle })
    .from(explorerCategories)
    .where(and(inArray(explorerCategories.slug, slugs), eq(explorerCategories.actif, true)))
  const parSlug = new Map(lignes.map((l) => [l.slug, l]))
  const nombreDe = (slug: string): number => {
    const ligne = parSlug.get(slug)
    return ligne === undefined ? 0 : compteurDe(compteurs.categories, ligne.id).nombre
  }
  const besoins = EXPLORER_BESOINS
    .map((b): BesoinExplorerDTO => ({
      slug: b.slug,
      libelle: b.libelle,
      description: b.description,
      icone: b.icone,
      visuel: b.visuel,
      nombre: b.categories.reduce((somme, slug) => somme + nombreDe(slug), 0),
      domaineSlug: b.domaineSlug,
    }))
    .filter((b) => b.nombre > 0)
  const selections = EXPLORER_SELECTIONS
    .map((s): SelectionExplorerDTO => {
      const metiers: ElementFilDTO[] = s.metiers.flatMap((slug) => {
        const ligne = parSlug.get(slug)
        return ligne !== undefined && nombreDe(slug) > 0 ? [{ slug, libelle: ligne.libelle }] : []
      })
      return { slug: s.slug, titre: s.titre, description: s.description, metiers, nombre: s.metiers.reduce((somme, slug) => somme + nombreDe(slug), 0) }
    })
    .filter((s) => s.nombre > 0)
  return { besoins, selections }
}
