// Explorer v1 : rattachement NORMALISÉ du texte libre de la vitrine (`metier`, `ville`) à la taxonomie et à la liste des villes d'Explorer.
// Le texte libre reste la saisie affichée ; ce rattachement ne sert qu'aux pages par catégorie et par ville. Jamais de devinette : seule une
// égalité EXACTE après normalisation (casse, accents, espaces) rattache. La normalisation SQL est celle des migrations 0039 et 0040.
import { sql } from 'drizzle-orm'
import type { SQL } from 'drizzle-orm'
import type { Transaction } from '../vitrine-acces'

/** Jumeau SQL de `normaliserTerme` (shared/explorer.ts) : minuscules, sans accents, espaces réduits. */
function sqlNormalise(texte: string): SQL {
  return sql`btrim(regexp_replace(lower(f_unaccent(${texte}::text)), '\\s+', ' ', 'g'))`
}

/**
 * Métier ACTIF de niveau 3 dont le libellé (prioritaire) ou un synonyme égale le texte ; null si aucun (l'appelant conserve alors l'ancien
 * rattachement : un texte qui ne correspond à rien ne détache pas un choix du professionnel).
 */
export async function rapprocherMetier(tx: Transaction, texte: string | null): Promise<string | null> {
  if (texte === null) return null
  const resultat = await tx.execute<{ id: string }>(sql`
    SELECT id FROM (
      SELECT c.id, 0 AS priorite FROM explorer_categories c
        WHERE c.niveau = 3 AND c.actif AND btrim(regexp_replace(lower(f_unaccent(c.libelle)), '\\s+', ' ', 'g')) = ${sqlNormalise(texte)}
      UNION ALL
      SELECT s.categorie_id, 1 FROM explorer_synonymes s
        JOIN explorer_categories c ON c.id = s.categorie_id AND c.niveau = 3 AND c.actif
        WHERE s.terme_normalise = ${sqlNormalise(texte)}
    ) candidats
    ORDER BY priorite, id
    LIMIT 1`)
  return resultat.rows[0]?.id ?? null
}

/** Ville ACTIVE du PAYS de la vitrine dont une variante égale le texte ; null sans correspondance (la ville est purement dérivée). */
export async function rapprocherVille(tx: Transaction, ville: string | null, pays: string | null): Promise<string | null> {
  if (ville === null || pays === null) return null
  const resultat = await tx.execute<{ id: string }>(sql`
    SELECT e.id FROM explorer_villes_variantes x
      JOIN explorer_villes e ON e.id = x.ville_id AND e.actif
    WHERE x.pays_code = upper(btrim(${pays}::text)) AND e.pays_code = x.pays_code
      AND x.terme_normalise = ${sqlNormalise(ville)}
    ORDER BY e.id
    LIMIT 1`)
  return resultat.rows[0]?.id ?? null
}
