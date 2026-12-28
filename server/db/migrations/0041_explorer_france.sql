-- Explorer en France : aligne le dépôt sur la production et ajoute les villes françaises. DONNÉES SEULEMENT, aucun changement de schéma.
-- Pourquoi : 0039 n'ouvre que six pays et n'a aucune ville française. La France a été ouverte à la main en production le 2026-12-23
-- (`pays.explorer_ouvert`), avec deux vitrines réelles, à Fresnes et à Livry-Gargan : sa page n'y liste aucune ville, et une base neuve
-- n'a pas la France du tout.
--  1. ouvre FR à Explorer (sans effet en production : déjà ouverte) ;
--  2. ajoute 14 villes et leurs 15 écritures (conventions de 0039 : `ville-<pays>-<slug>`, `var-<pays>-<écriture>`) ;
--  3. rattache les vitrines FRANÇAISES sans ville dont la ville saisie correspond (même requête que 0039 et 0040, limitée à FR).
-- AUCUNE ouverture de vitrine : les dates d'Explorer (ouverture, choix, prévenance, exclusion, avis vu) et `updated_at` ne sont ni lues
-- ni écrites.
-- Fichier drizzle-kit `generate --custom` : l'instantané meta/0041_snapshot.json est celui de 0040 (un `db:generate` doit répondre
-- « No schema changes »).
-- Verrous : aucun DDL. Verrous de ligne seulement (la ligne FR de `pays`, les vitrines rattachées) ; lectures et écritures continuent.
-- `explorer_texte` (colonne générée) ne dépend pas du rattachement. Pas d'index ajouté : l'égalité (pays_code, terme_normalise) est servie
-- par explorer_villes_variantes_pays_terme_unique.
-- Isolation : chaque vitrine est reliée au catalogue GLOBAL des villes, d'après son propre texte ; aucune donnée d'un autre compte.
-- Idempotent : un rejeu ne change rien, et ne rouvre pas la France si l'administration l'a refermée depuis (l'étape 1 ne s'applique que
-- tant qu'aucune ville de cette migration n'existe : elle DOIT donc rester avant l'étape 2).

-- 1. Ouverture de la France, au premier passage seulement.
UPDATE "pays" SET "explorer_ouvert" = true
WHERE "code" = 'FR' AND NOT "explorer_ouvert"
  AND NOT EXISTS (SELECT 1 FROM "explorer_villes" e WHERE e."id" LIKE 'ville-fr-%');--> statement-breakpoint

-- 2. Villes. Insérées seulement si le pays existe. Fresnes : celle du Val-de-Marne ; Livry-Gargan : Seine-Saint-Denis.
INSERT INTO "explorer_villes" ("id","pays_code","slug","libelle")
SELECT v."id", v."pays_code", v."slug", v."libelle" FROM (VALUES
 ('ville-fr-paris','FR','paris','Paris'),
 ('ville-fr-marseille','FR','marseille','Marseille'),
 ('ville-fr-lyon','FR','lyon','Lyon'),
 ('ville-fr-toulouse','FR','toulouse','Toulouse'),
 ('ville-fr-nice','FR','nice','Nice'),
 ('ville-fr-nantes','FR','nantes','Nantes'),
 ('ville-fr-montpellier','FR','montpellier','Montpellier'),
 ('ville-fr-strasbourg','FR','strasbourg','Strasbourg'),
 ('ville-fr-bordeaux','FR','bordeaux','Bordeaux'),
 ('ville-fr-lille','FR','lille','Lille'),
 ('ville-fr-rennes','FR','rennes','Rennes'),
 ('ville-fr-grenoble','FR','grenoble','Grenoble'),
 ('ville-fr-fresnes','FR','fresnes','Fresnes'),
 ('ville-fr-livry-gargan','FR','livry-gargan','Livry-Gargan')
) AS v("id","pays_code","slug","libelle")
WHERE EXISTS (SELECT 1 FROM "pays" p WHERE p."code" = v."pays_code")
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- Écritures (sans elles, aucune ville saisie ne serait rattachée). La ville est retrouvée par (pays, slug) et non par son identifiant : si
-- une ville du même slug a été ajoutée à la main sous un autre identifiant, l'INSERT ci-dessus l'a laissée en place et elle est utilisée.
INSERT INTO "explorer_villes_variantes" ("id","ville_id","pays_code","terme")
SELECT x."id", e."id", e."pays_code", x."terme" FROM (VALUES
 ('var-fr-paris','paris','Paris'),
 ('var-fr-marseille','marseille','Marseille'),
 ('var-fr-lyon','lyon','Lyon'),
 ('var-fr-toulouse','toulouse','Toulouse'),
 ('var-fr-nice','nice','Nice'),
 ('var-fr-nantes','nantes','Nantes'),
 ('var-fr-montpellier','montpellier','Montpellier'),
 ('var-fr-strasbourg','strasbourg','Strasbourg'),
 ('var-fr-bordeaux','bordeaux','Bordeaux'),
 ('var-fr-lille','lille','Lille'),
 ('var-fr-rennes','rennes','Rennes'),
 ('var-fr-grenoble','grenoble','Grenoble'),
 ('var-fr-fresnes','fresnes','Fresnes'),
 ('var-fr-livry-gargan','livry-gargan','Livry-Gargan'),
 ('var-fr-livry_gargan','livry-gargan','Livry Gargan')
) AS x("id","slug","terme")
JOIN "explorer_villes" e ON e."pays_code" = 'FR' AND e."slug" = x."slug"
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- 3. Rattachement : égalité EXACTE du texte normalisé (casse, accents, espaces) avec une écriture d'une ville ACTIVE, jamais une devinette
-- (« Paris 15e » reste sans ville). Seules les vitrines SANS ville rattachée sont touchées.
UPDATE "vitrines" v SET "explorer_ville_id" = e."id"
FROM "explorer_villes_variantes" x JOIN "explorer_villes" e ON e."id" = x."ville_id" AND e."actif"
WHERE v."explorer_ville_id" IS NULL
  AND v."ville" IS NOT NULL
  AND v."pays" = 'FR'
  AND v."pays" = x."pays_code"
  AND x."terme_normalise" = btrim(regexp_replace(lower(f_unaccent(v."ville")), '\s+', ' ', 'g'));

-- ROLLBACK (manuel : drizzle-kit n'a pas de « down »). À exécuter dans une transaction, AVANT le retour arrière de 0040 (ordre inverse des
-- migrations). PERTE : le rattachement des vitrines à ces 14 villes (clé étrangère ON DELETE SET NULL ; le texte saisi reste, et rejouer
-- la migration les rattache de nouveau). Une ville ajoutée à la main (autre identifiant) reste, avec les vitrines qui y sont rattachées.
-- La France n'est refermée que si aucune vitrine française n'est ouverte à Explorer : en production elle était ouverte AVANT cette
-- migration, la refermer masquerait deux vitrines réelles ; sur une base neuve, elle revient à l'état fermé. Dernière ligne : journal
-- drizzle (created_at = valeur « when » de l'idx 41 de meta/_journal.json, soit 1798314667941).
-- BEGIN;
-- DELETE FROM explorer_villes_variantes WHERE id IN ('var-fr-paris','var-fr-marseille','var-fr-lyon','var-fr-toulouse','var-fr-nice','var-fr-nantes','var-fr-montpellier','var-fr-strasbourg','var-fr-bordeaux','var-fr-lille','var-fr-rennes','var-fr-grenoble','var-fr-fresnes','var-fr-livry-gargan','var-fr-livry_gargan');
-- DELETE FROM explorer_villes WHERE id IN ('ville-fr-paris','ville-fr-marseille','ville-fr-lyon','ville-fr-toulouse','ville-fr-nice','ville-fr-nantes','ville-fr-montpellier','ville-fr-strasbourg','ville-fr-bordeaux','ville-fr-lille','ville-fr-rennes','ville-fr-grenoble','ville-fr-fresnes','ville-fr-livry-gargan');
-- UPDATE pays SET explorer_ouvert = false WHERE code = 'FR' AND NOT EXISTS (SELECT 1 FROM vitrines WHERE pays = 'FR' AND explorer_ouvert_le IS NOT NULL);
-- DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1798314667941; -- when de l'idx 41 de meta/_journal.json
-- COMMIT;
