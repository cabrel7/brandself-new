-- Explorer, côté studio : avis « votre vitrine apparaît dans Explorer » et rattachement métier/ville des vitrines existantes.
--  1. `vitrines.explorer_avis_vu_le` (timestamptz, NULLABLE, sans DEFAULT) : date à laquelle le professionnel a vu l'avis dans le studio ;
--  2. rétro-remplissage IDEMPOTENT du rattachement normalisé (`explorer_metier_id`, `explorer_ville_id`) des vitrines qui n'en ont pas :
--     les requêtes et la normalisation sont EXACTEMENT celles de l'étape 10 de 0039 (voir ce fichier) : des vitrines créées ou modifiées
--     depuis 0039 n'ont pas été rattachées, car aucun code applicatif ne le faisait.
-- Fichier drizzle-kit (snapshot meta/0040_snapshot.json et journal générés à partir de shared/db/schema.ts ; un second `db:generate`
-- doit répondre « No schema changes »). Le IF NOT EXISTS, le commentaire de colonne, le rétro-remplissage gardé par IS NULL et le bloc de
-- retour arrière (en fin de fichier) sont ajoutés à la main.
-- AUCUNE ouverture automatique : `explorer_ouvert_le`, `explorer_choisi_le`, `explorer_prevenu_le` et `explorer_exclu_le` ne sont ni lues
-- ni écrites par cette migration (les comptes existants sont ouverts séparément, à la main).
-- Verrous : ADD COLUMN d'une colonne nullable SANS DEFAULT = métadonnées seulement (catalogue), instantané, aucune réécriture de la table
-- ni scan ; le verrou ACCESS EXCLUSIVE est tenu un instant. Les deux UPDATE du rétro-remplissage ne verrouillent que les lignes
-- modifiées (ROW EXCLUSIVE sur la table : lectures et écritures concurrentes continuent) ; `vitrines` compte quelques dizaines de
-- lignes en production (comptes de test), donc ni lot ni CONCURRENTLY n'est nécessaire. `explorer_texte` (colonne générée) ne dépend
-- pas du rattachement : aucune réécriture. Aucun index ajouté (la colonne n'est lue que par vitrine, sur la clé primaire).
-- Isolation : colonne portée par la vitrine du compte authentifié, lue et écrite par les services serveur toujours scopés par cette
-- vitrine ; jamais exposée au visiteur. Aucune donnée d'un autre tenant n'est lue : le rétro-remplissage relie une vitrine aux
-- catalogues GLOBAUX (sans donnée personnelle), et la ville est celle du PAYS de la vitrine (variantes uniques par pays).
-- Idempotent : rejouable sans erreur ni effet (la colonne est gardée par IF NOT EXISTS ; le rétro-remplissage ne touche que les
-- lignes dont le rattachement est encore NULL, donc jamais un choix explicite du professionnel, et ce qu'il a rattaché ne l'est plus).

-- 1. Avis vu. Nullable sans DEFAULT : aucune réécriture de table.
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_avis_vu_le" timestamp with time zone;--> statement-breakpoint
COMMENT ON COLUMN "vitrines"."explorer_avis_vu_le" IS 'Date à laquelle le professionnel a vu l''avis « votre vitrine apparaît dans Explorer » dans le studio (NULL = pas encore vu). Migration 0040.';--> statement-breakpoint

-- 2. Rétro-remplissage (même requête que 0039, étape 10). Seules les vitrines SANS rattachement sont touchées ; `updated_at` n'est pas modifié.
-- Métier : le texte libre `vitrines.metier`, normalisé comme `terme_normalise`, doit être égal au libellé d'un métier ACTIF (niveau 3)
-- ou à un de ses synonymes ; le libellé l'emporte sur un synonyme. Ce qui ne correspond à rien reste sans rattachement (le
-- professionnel le choisira dans le studio) : jamais une devinette.
WITH "candidats" AS (
  SELECT btrim(regexp_replace(lower(f_unaccent(c."libelle")), '\s+', ' ', 'g')) AS "terme", c."id", 0 AS "priorite"
  FROM "explorer_categories" c WHERE c."niveau" = 3 AND c."actif"
  UNION ALL
  SELECT s."terme_normalise", s."categorie_id", 1
  FROM "explorer_synonymes" s JOIN "explorer_categories" c ON c."id" = s."categorie_id" AND c."niveau" = 3 AND c."actif"
), "choisis" AS (
  SELECT DISTINCT ON ("terme") "terme", "id" FROM "candidats" ORDER BY "terme", "priorite", "id"
)
UPDATE "vitrines" v SET "explorer_metier_id" = ch."id"
FROM "choisis" ch
WHERE v."explorer_metier_id" IS NULL
  AND ch."terme" = btrim(regexp_replace(lower(f_unaccent(v."metier")), '\s+', ' ', 'g'));--> statement-breakpoint
-- Ville : le texte libre `vitrines.ville`, normalisé, égal à une variante d'une ville ACTIVE DU MÊME PAYS que `vitrines.pays`
-- (unique par pays : au plus une ville). Sans pays, ou ville d'un autre pays, aucun rattachement.
UPDATE "vitrines" v SET "explorer_ville_id" = e."id"
FROM "explorer_villes_variantes" x JOIN "explorer_villes" e ON e."id" = x."ville_id" AND e."actif"
WHERE v."explorer_ville_id" IS NULL
  AND v."ville" IS NOT NULL
  AND v."pays" = x."pays_code"
  AND x."terme_normalise" = btrim(regexp_replace(lower(f_unaccent(v."ville")), '\s+', ' ', 'g'));

-- ROLLBACK (manuel : drizzle-kit n'a pas de « down »). À exécuter dans une transaction, en tant que propriétaire, AVANT le retour arrière
-- de 0039 (ordre inverse des migrations). PERTE : la date « avis vu » de toutes les vitrines. Le rétro-remplissage n'est PAS annulé :
-- une vitrine rattachée par cette migration est indiscernable d'une vitrine rattachée par son propriétaire, et `explorer_metier_id` /
-- `explorer_ville_id` sont de toute façon retirés par le retour arrière de 0039. Ordre : colonne, puis journal drizzle
-- (created_at = valeur « when » de l'idx 40 de meta/_journal.json, soit 1797956583902).
-- BEGIN;
-- ALTER TABLE vitrines DROP COLUMN IF EXISTS explorer_avis_vu_le;
-- DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1797956583902; -- when de l'idx 40 de meta/_journal.json
-- COMMIT;
