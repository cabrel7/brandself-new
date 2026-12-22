-- Explorer v1 (annuaire) : catalogues de découverte, ouverture par vitrine, pays ouverts, source de visite `explorer`, e-mails.
--  1. pré-contrôle : échoue avec un message clair si une vitrine porte déjà le username `explorer` (nom réservé : shared/reserved.ts) ;
--  2. extensions `pg_trgm` (recherche tolérante aux fautes) et `unaccent`, fonction `f_unaccent(text)` IMMUTABLE (enveloppe de
--     unaccent : la fonction native est seulement STABLE, donc inutilisable dans une colonne générée ou un index) ;
--  3. `pays.explorer_ouvert` (défaut false) ; vrai pour CM, CI, SN, GA, CG, BJ seulement, UNE fois, à l'ajout de la colonne ;
--  4. quatre tables de catalogue GLOBALES : `explorer_categories` (taxonomie à 3 niveaux : domaine, catégorie, métier),
--     `explorer_synonymes`, `explorer_villes`, `explorer_villes_variantes` ;
--  5. `vitrines` : état d'Explorer (quatre dates, motif d'exclusion), rattachement normalisé (`explorer_metier_id`,
--     `explorer_ville_id`), texte de recherche généré `explorer_texte`, CHECK d'exclusion, trois index, déclencheur de niveau ;
--  6. `vues.source` et `statistiques_jour_sources.source` : source `explorer` ajoutée (19 sources) ;
--  7. outbox : trois types d'e-mail de service, `utilisateur_explorer_prevenance` (occurrence `EXPLORER:V1`),
--     `utilisateur_explorer_exclue`, `utilisateur_explorer_retablie`, ajoutés à emails_transactionnels_type_check (liste COMPLÈTE :
--     les 22 types de 0037 + 3 = 25) ET à emails_transactionnels_occurrence_requise_check ;
--  8. DONNÉES DE PRODUCTION (comme `pays` en 0032 : un catalogue est créé par migration) : 13 domaines, 25 catégories, 36 métiers,
--     leurs synonymes, 40 villes de 6 pays et leurs variantes ; puis rétro-remplissage des vitrines existantes (SQL, plus bas).
-- Fichier drizzle-kit (snapshot meta/0039_snapshot.json et journal générés à partir de shared/db/schema.ts ; les noms de tables,
-- contraintes et index sont ceux de drizzle-kit : un second `db:generate` doit répondre « No schema changes »). La forme
-- idempotente (IF [NOT] EXISTS, clés étrangères gardées, NOT VALID + VALIDATE, données avec ON CONFLICT), le pré-contrôle, la fonction
-- f_unaccent, le déclencheur, les données et le bloc ROLLBACK sont ajoutés à la main. Sources côté application : shared/explorer.ts
-- (niveaux, format de slug, types d'e-mail, `normaliserTerme`), shared/jobs.ts (TRANSACTIONAL_EMAIL_TYPES), shared/statistiques.ts
-- (SOURCES_STAT), shared/onboarding.ts (METIERS_SUGGERES). Garder synchronisées.
-- Décisions de structure (écarts et ajouts par rapport au brief, à relire) :
--  (a) Hiérarchie : la clé étrangère composite (parent_id, parent_niveau) -> (id, niveau) ne s'applique PAS si l'une des deux colonnes
--      est NULL (MATCH SIMPLE) : avec seulement `(niveau = 1) = (parent_id IS NULL)` et `parent_niveau = niveau - 1`, un métier
--      avec parent_id renseigné et parent_niveau NULL passerait (le second CHECK vaut NULL, donc accepté). Le CHECK
--      explorer_categories_parent_niveau_check exige donc `(parent_id IS NULL) = (parent_niveau IS NULL)` ET `parent_niveau = niveau - 1`.
--  (b) `terme_normalise` (synonymes, variantes) est une colonne GÉNÉRÉE (btrim(regexp_replace(lower(f_unaccent(terme)), '\s+', ' ',
--      'g')), jumeau de `normaliserTerme`) : aucune divergence possible entre `terme` et sa forme normalisée, l'application n'écrit
--      que `terme`. Les accents n'ont donc pas de ligne propre dans les variantes : elles portent les autres écritures (avec ou sans
--      tiret, anciens noms). `explorer_villes_variantes.pays_code` est contraint à celui de la ville par une clé composite
--      (ville_id, pays_code) -> explorer_villes(id, pays_code) (unique ajoutée) : pas de variante rattachée à une ville d'un autre pays.
--  (c) `vitrines.explorer_metier_id` doit viser un métier (niveau 3) : une clé étrangère simple ne peut pas l'exprimer. Le déclencheur
--      vitrines_explorer_metier_niveau (BEFORE INSERT OR UPDATE OF explorer_metier_id, SQLSTATE 23514) le garantit. Il ne couvre pas
--      un changement de niveau d'une catégorie DÉJÀ rattachée : le niveau d'une catégorie ne change pas (aucune écriture applicative).
--  (d) `explorer_texte` (colonne générée STOCKÉE) : prenom, nom, metier, accroche, ville ; titre, bio et services n'y sont pas.
--      Une colonne générée est en lecture seule : un INSERT/UPDATE qui l'écrit est refusé (428C9).
--  (e) Les trois e-mails d'Explorer sont `transactionnel` (e-mails de service : prévenance avant apparition, exclusion, rétablissement)
--      et à occurrence OBLIGATOIRE : une exclusion rétablie puis reposée doit pouvoir être notifiée de nouveau, ce qu'une occurrence
--      vide (unique par entité, type et occurrence) interdirait. emails_transactionnels_categorie_type_check et
--      emails_transactionnels_entite_coherence_check n'ont PAS besoin de changer : les trois types commencent par `utilisateur_` (entité
--      `utilisateur`) et ne sont pas `relationnel`. Occurrence : 32 caractères au plus, `^[0-9A-Z:.-]*$` (`EXPLORER:V1` = 11).
--  (f) Index : GIN trigramme de `explorer_synonymes.terme_normalise` (recherche d'un besoin saisi, tolérante aux fautes) ; GIN trigramme de
--      `vitrines.explorer_texte` (recherche `/explorer/recherche`) ; deux index PARTIELS sur vitrines (métier, ville) limités aux
--      vitrines ouvertes et non exclues (pages `/explorer/categories/...` et `/explorer/lieux/...`) ; (parent_id, ordre) des catégories
--      (enfants dans l'ordre d'affichage) ; les unicités (slug, (pays_code, slug), (pays_code, terme_normalise)) servent les recherches
--      par égalité. Aucun index sur `explorer_synonymes.categorie_id` ni `explorer_villes_variantes.ville_id` : tables de quelques
--      centaines de lignes, clés parcourues seulement à la suppression d'un catalogue.
-- Verrous : `vitrines` reçoit une colonne GÉNÉRÉE STOCKÉE, qui RÉÉCRIT la table sous ACCESS EXCLUSIVE (et construit deux index GIN/btree
-- sans CONCURRENTLY : impossible dans la transaction de drizzle-kit migrate) ; acceptable : la table compte quelques dizaines de
-- lignes en production (comptes de test) ; à jouer hors pic. Les DROP/ADD CONSTRAINT de `vues`, `statistiques_jour_sources` et
-- `emails_transactionnels` prennent ACCESS EXCLUSIVE jusqu'au COMMIT et le VALIDATE (scan) se fait sous ce verrou (le NOT VALID +
-- VALIDATE ne raccourcit rien dans une transaction unique) : `vues` est purgée à 90 jours, l'outbox par notifications-purger.
-- `pays.explorer_ouvert` (constante) est une opération de métadonnées. Aucun NOT NULL n'est ajouté à une grosse table : les colonnes
-- ajoutées à `vitrines` sont nullables, `explorer_texte` est généré (jamais NULL parce que prenom, nom et metier sont NOT NULL).
-- Isolation : AUCUNE donnée de tenant dans les quatre catalogues (globaux, sans donnée personnelle). Les colonnes ajoutées à `vitrines`
-- sont lues et écrites par les services serveur, toujours scopées par la vitrine du compte authentifié ; `explorer_exclusion_motif` n'est
-- jamais renvoyé au visiteur. Le rattachement `explorer_metier_id` est RESTRICT (un métier utilisé ne se supprime pas), `explorer_ville_id`
-- SET NULL (une ville retirée ne supprime pas la vitrine).
-- Idempotent : rejouable sans erreur ni perte. Les données sont insérées avec ON CONFLICT DO NOTHING (une modification faite ensuite
-- par l'administration n'est jamais écrasée) ; l'ouverture des 6 pays ne s'applique qu'à l'AJOUT de la colonne (un rejeu ne rouvre pas un
-- pays fermé depuis) ; le rétro-remplissage ne touche que les vitrines sans rattachement.

-- 1. Pré-contrôle : `explorer` est un nom réservé (la route /explorer est une page de l'application, jamais une vitrine).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "vitrines" WHERE "username" = 'explorer') THEN
    RAISE EXCEPTION 'migration 0039 refusee : une vitrine utilise deja le username reserve "explorer" (le renommer avant de rejouer cette migration)';
  END IF;
END $$;
--> statement-breakpoint

-- 2. Extensions et fonction de normalisation. `unaccent` est STABLE : l'enveloppe IMMUTABLE (dictionnaire qualifié) est l'usage
-- documenté pour une colonne générée ou un index. Appel strict (NULL -> NULL), parallélisable.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
CREATE OR REPLACE FUNCTION f_unaccent(text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;--> statement-breakpoint

-- 3. Pays ouverts à Explorer. Les 6 pays sont ouverts une seule fois, à l'ajout de la colonne.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'pays' AND column_name = 'explorer_ouvert') THEN
    ALTER TABLE "pays" ADD COLUMN "explorer_ouvert" boolean DEFAULT false NOT NULL;
    UPDATE "pays" SET "explorer_ouvert" = true WHERE "code" IN ('CM','CI','SN','GA','CG','BJ');
  END IF;
END $$;
--> statement-breakpoint

-- 4. Catalogues.
CREATE TABLE IF NOT EXISTS "explorer_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"parent_id" text,
	"niveau" smallint NOT NULL,
	"parent_niveau" smallint,
	"slug" text NOT NULL,
	"libelle" text NOT NULL,
	"description" text,
	"ordre" integer DEFAULT 0 NOT NULL,
	"actif" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "explorer_categories_slug_unique" UNIQUE("slug"),
	CONSTRAINT "explorer_categories_id_niveau_unique" UNIQUE("id","niveau"),
	CONSTRAINT "explorer_categories_niveau_check" CHECK ("explorer_categories"."niveau" BETWEEN 1 AND 3),
	CONSTRAINT "explorer_categories_parent_check" CHECK (("explorer_categories"."niveau" = 1) = ("explorer_categories"."parent_id" IS NULL)),
	CONSTRAINT "explorer_categories_parent_niveau_check" CHECK (("explorer_categories"."parent_id" IS NULL) = ("explorer_categories"."parent_niveau" IS NULL) AND ("explorer_categories"."parent_niveau" IS NULL OR "explorer_categories"."parent_niveau" = "explorer_categories"."niveau" - 1)),
	CONSTRAINT "explorer_categories_slug_check" CHECK (char_length("explorer_categories"."slug") BETWEEN 1 AND 80 AND "explorer_categories"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "explorer_categories_libelle_check" CHECK (char_length(btrim("explorer_categories"."libelle")) BETWEEN 2 AND 80),
	CONSTRAINT "explorer_categories_description_check" CHECK ("explorer_categories"."description" IS NULL OR char_length("explorer_categories"."description") <= 600),
	CONSTRAINT "explorer_categories_ordre_check" CHECK ("explorer_categories"."ordre" >= 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "explorer_synonymes" (
	"id" text PRIMARY KEY NOT NULL,
	"categorie_id" text NOT NULL,
	"terme" text NOT NULL,
	"terme_normalise" text GENERATED ALWAYS AS (btrim(regexp_replace(lower(f_unaccent("terme")), '\s+', ' ', 'g'))) STORED NOT NULL,
	CONSTRAINT "explorer_synonymes_terme_normalise_unique" UNIQUE("terme_normalise"),
	CONSTRAINT "explorer_synonymes_terme_check" CHECK (char_length(btrim("explorer_synonymes"."terme")) BETWEEN 2 AND 80)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "explorer_villes" (
	"id" text PRIMARY KEY NOT NULL,
	"pays_code" text NOT NULL,
	"slug" text NOT NULL,
	"libelle" text NOT NULL,
	"actif" boolean DEFAULT true NOT NULL,
	CONSTRAINT "explorer_villes_pays_slug_unique" UNIQUE("pays_code","slug"),
	CONSTRAINT "explorer_villes_id_pays_unique" UNIQUE("id","pays_code"),
	CONSTRAINT "explorer_villes_slug_check" CHECK (char_length("explorer_villes"."slug") BETWEEN 1 AND 80 AND "explorer_villes"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	CONSTRAINT "explorer_villes_libelle_check" CHECK (char_length(btrim("explorer_villes"."libelle")) BETWEEN 2 AND 80)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "explorer_villes_variantes" (
	"id" text PRIMARY KEY NOT NULL,
	"ville_id" text NOT NULL,
	"pays_code" text NOT NULL,
	"terme" text NOT NULL,
	"terme_normalise" text GENERATED ALWAYS AS (btrim(regexp_replace(lower(f_unaccent("terme")), '\s+', ' ', 'g'))) STORED NOT NULL,
	CONSTRAINT "explorer_villes_variantes_pays_terme_unique" UNIQUE("pays_code","terme_normalise"),
	CONSTRAINT "explorer_villes_variantes_terme_check" CHECK (char_length(btrim("explorer_villes_variantes"."terme")) BETWEEN 2 AND 80)
);
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'explorer_categories_parent_fk' AND conrelid = 'public.explorer_categories'::regclass) THEN
    ALTER TABLE "explorer_categories" ADD CONSTRAINT "explorer_categories_parent_fk" FOREIGN KEY ("parent_id","parent_niveau") REFERENCES "public"."explorer_categories"("id","niveau") ON DELETE restrict ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'explorer_synonymes_categorie_id_explorer_categories_id_fk' AND conrelid = 'public.explorer_synonymes'::regclass) THEN
    ALTER TABLE "explorer_synonymes" ADD CONSTRAINT "explorer_synonymes_categorie_id_explorer_categories_id_fk" FOREIGN KEY ("categorie_id") REFERENCES "public"."explorer_categories"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'explorer_villes_pays_code_pays_code_fk' AND conrelid = 'public.explorer_villes'::regclass) THEN
    ALTER TABLE "explorer_villes" ADD CONSTRAINT "explorer_villes_pays_code_pays_code_fk" FOREIGN KEY ("pays_code") REFERENCES "public"."pays"("code") ON DELETE no action ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'explorer_villes_variantes_ville_fk' AND conrelid = 'public.explorer_villes_variantes'::regclass) THEN
    ALTER TABLE "explorer_villes_variantes" ADD CONSTRAINT "explorer_villes_variantes_ville_fk" FOREIGN KEY ("ville_id","pays_code") REFERENCES "public"."explorer_villes"("id","pays_code") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "explorer_categories_parent_ordre_idx" ON "explorer_categories" USING btree ("parent_id","ordre");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "explorer_synonymes_terme_trgm_idx" ON "explorer_synonymes" USING gin ("terme_normalise" gin_trgm_ops);--> statement-breakpoint

-- 5. Vitrines : état d'Explorer, rattachement normalisé, texte de recherche.
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_ouvert_le" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_choisi_le" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_prevenu_le" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_exclu_le" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_exclusion_motif" text;--> statement-breakpoint
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_metier_id" text;--> statement-breakpoint
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_ville_id" text;--> statement-breakpoint
ALTER TABLE "vitrines" ADD COLUMN IF NOT EXISTS "explorer_texte" text GENERATED ALWAYS AS (lower(f_unaccent("prenom" || ' ' || "nom" || ' ' || "metier" || ' ' || coalesce("accroche", '') || ' ' || coalesce("ville", '')))) STORED;--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vitrines_explorer_metier_id_explorer_categories_id_fk' AND conrelid = 'public.vitrines'::regclass) THEN
    ALTER TABLE "vitrines" ADD CONSTRAINT "vitrines_explorer_metier_id_explorer_categories_id_fk" FOREIGN KEY ("explorer_metier_id") REFERENCES "public"."explorer_categories"("id") ON DELETE restrict ON UPDATE no action;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'vitrines_explorer_ville_id_explorer_villes_id_fk' AND conrelid = 'public.vitrines'::regclass) THEN
    ALTER TABLE "vitrines" ADD CONSTRAINT "vitrines_explorer_ville_id_explorer_villes_id_fk" FOREIGN KEY ("explorer_ville_id") REFERENCES "public"."explorer_villes"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vitrines_explorer_metier_idx" ON "vitrines" USING btree ("explorer_metier_id") WHERE "vitrines"."explorer_ouvert_le" IS NOT NULL AND "vitrines"."explorer_exclu_le" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vitrines_explorer_ville_idx" ON "vitrines" USING btree ("explorer_ville_id") WHERE "vitrines"."explorer_ouvert_le" IS NOT NULL AND "vitrines"."explorer_exclu_le" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vitrines_explorer_texte_trgm_idx" ON "vitrines" USING gin ("explorer_texte" gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "vitrines" DROP CONSTRAINT IF EXISTS "vitrines_explorer_exclusion_check";--> statement-breakpoint
ALTER TABLE "vitrines" ADD CONSTRAINT "vitrines_explorer_exclusion_check" CHECK (("vitrines"."explorer_exclu_le" IS NULL AND "vitrines"."explorer_exclusion_motif" IS NULL)
        OR ("vitrines"."explorer_exclu_le" IS NOT NULL AND "vitrines"."explorer_exclusion_motif" IS NOT NULL
          AND char_length(btrim("vitrines"."explorer_exclusion_motif")) BETWEEN 5 AND 500)) NOT VALID;--> statement-breakpoint
ALTER TABLE "vitrines" VALIDATE CONSTRAINT "vitrines_explorer_exclusion_check";--> statement-breakpoint

-- Déclencheur de niveau : `explorer_metier_id` ne vise qu'un MÉTIER (niveau 3). Une clé étrangère simple ne peut pas l'exprimer.
CREATE OR REPLACE FUNCTION vitrines_explorer_metier_niveau() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF NEW.explorer_metier_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM explorer_categories WHERE id = NEW.explorer_metier_id AND niveau = 3) THEN
    RAISE EXCEPTION 'vitrines.explorer_metier_id doit viser un metier (niveau 3)' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS vitrines_explorer_metier_niveau ON "vitrines";--> statement-breakpoint
CREATE TRIGGER vitrines_explorer_metier_niveau BEFORE INSERT OR UPDATE OF explorer_metier_id ON "vitrines" FOR EACH ROW EXECUTE FUNCTION vitrines_explorer_metier_niveau();--> statement-breakpoint

-- 6. Source de visite `explorer` (19 sources). Liste recopiée de shared/db/schema.ts.
ALTER TABLE "statistiques_jour_sources" DROP CONSTRAINT IF EXISTS "sjs_source_check";--> statement-breakpoint
ALTER TABLE "vues" DROP CONSTRAINT IF EXISTS "vues_source_check";--> statement-breakpoint
ALTER TABLE "statistiques_jour_sources" ADD CONSTRAINT "sjs_source_check" CHECK ("statistiques_jour_sources"."source" IN ('direct','interne','google','bing','duckduckgo','yahoo','facebook','instagram','linkedin','twitter','x','youtube','tiktok','whatsapp','telegram','pinterest','reddit','explorer','autre')) NOT VALID;--> statement-breakpoint
ALTER TABLE "vues" ADD CONSTRAINT "vues_source_check" CHECK ("vues"."source" IN ('direct','interne','google','bing','duckduckgo','yahoo','facebook','instagram','linkedin','twitter','x','youtube','tiktok','whatsapp','telegram','pinterest','reddit','explorer','autre')) NOT VALID;--> statement-breakpoint
ALTER TABLE "statistiques_jour_sources" VALIDATE CONSTRAINT "sjs_source_check";--> statement-breakpoint
ALTER TABLE "vues" VALIDATE CONSTRAINT "vues_source_check";--> statement-breakpoint

-- 7. Outbox : les trois e-mails d'Explorer. Liste COMPLÈTE : les 22 types existants (0016, 0017, 0020, 0021, 0029, 0036, 0037) + 3.
ALTER TABLE "emails_transactionnels" DROP CONSTRAINT IF EXISTS "emails_transactionnels_type_check";--> statement-breakpoint
ALTER TABLE "emails_transactionnels" DROP CONSTRAINT IF EXISTS "emails_transactionnels_occurrence_requise_check";--> statement-breakpoint
ALTER TABLE "emails_transactionnels" ADD CONSTRAINT "emails_transactionnels_type_check" CHECK ("emails_transactionnels"."type" IN (
        'reservation_professionnel_nouvelle',
        'reservation_visiteur_recue',
        'reservation_visiteur_confirmee',
        'reservation_visiteur_annulee',
        'reservation_visiteur_refusee',
        'demande_professionnel_nouvelle',
        'demande_visiteur_recue',
        'message_professionnel_nouvelle',
        'reservation_visiteur_rappel',
        'utilisateur_resume_hebdo',
        'utilisateur_rappel_journee',
        'abonnement_rappel',
        'paiement_confirme',
        'utilisateur_suspendu',
        'utilisateur_reactive',
        'utilisateur_jours_offerts',
        'utilisateur_depubliee',
        'abonnement_essai_services',
        'abonnement_essai_statistiques',
        'abonnement_essai_constat',
        'abonnement_grace_rappel',
        'abonnement_constat',
        'utilisateur_explorer_prevenance',
        'utilisateur_explorer_exclue',
        'utilisateur_explorer_retablie'
      )) NOT VALID;--> statement-breakpoint
ALTER TABLE "emails_transactionnels" ADD CONSTRAINT "emails_transactionnels_occurrence_requise_check" CHECK ("emails_transactionnels"."type" NOT IN ('reservation_visiteur_rappel','utilisateur_resume_hebdo','utilisateur_rappel_journee','abonnement_rappel','abonnement_essai_services','abonnement_essai_statistiques','abonnement_essai_constat','abonnement_grace_rappel','abonnement_constat','utilisateur_explorer_prevenance','utilisateur_explorer_exclue','utilisateur_explorer_retablie')
        OR "emails_transactionnels"."occurrence" <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "emails_transactionnels" VALIDATE CONSTRAINT "emails_transactionnels_type_check";--> statement-breakpoint
ALTER TABLE "emails_transactionnels" VALIDATE CONSTRAINT "emails_transactionnels_occurrence_requise_check";--> statement-breakpoint

-- 8. Données de production. Taxonomie (3 niveaux, parents insérés avant leurs enfants : clé étrangère composite).
-- Niveau 1 : 13 domaines.
INSERT INTO "explorer_categories" ("id","parent_id","niveau","parent_niveau","slug","libelle","ordre") VALUES
 ('cat-sante',NULL,1,NULL,'sante','Santé',10),
 ('cat-bien-etre-beaute',NULL,1,NULL,'bien-etre-beaute','Bien-être et beauté',20),
 ('cat-droit-justice',NULL,1,NULL,'droit-justice','Droit et justice',30),
 ('cat-finance-comptabilite',NULL,1,NULL,'finance-comptabilite','Finance et comptabilité',40),
 ('cat-conseil-management',NULL,1,NULL,'conseil-management','Conseil et management',50),
 ('cat-coaching-developpement-personnel',NULL,1,NULL,'coaching-developpement-personnel','Coaching et développement personnel',60),
 ('cat-formation-enseignement',NULL,1,NULL,'formation-enseignement','Formation et enseignement',70),
 ('cat-technologie-numerique',NULL,1,NULL,'technologie-numerique','Technologie et numérique',80),
 ('cat-creation-design-communication',NULL,1,NULL,'creation-design-communication','Création, design et communication',90),
 ('cat-photo-video-evenementiel',NULL,1,NULL,'photo-video-evenementiel','Photo, vidéo et événementiel',100),
 ('cat-batiment-architecture-immobilier',NULL,1,NULL,'batiment-architecture-immobilier','Bâtiment, architecture et immobilier',110),
 ('cat-artisanat-services-domicile',NULL,1,NULL,'artisanat-services-domicile','Artisanat et services à domicile',120),
 ('cat-mode-couture',NULL,1,NULL,'mode-couture','Mode et couture',130)
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- Niveau 2 : 25 catégories.
INSERT INTO "explorer_categories" ("id","parent_id","niveau","parent_niveau","slug","libelle","ordre") VALUES
 ('cat-medecine','cat-sante',2,1,'medecine','Médecine',10),
 ('cat-soins-dentaires','cat-sante',2,1,'soins-dentaires','Soins dentaires',20),
 ('cat-sante-mentale','cat-sante',2,1,'sante-mentale','Santé mentale',30),
 ('cat-soins-reeducation','cat-sante',2,1,'soins-reeducation','Soins et rééducation',40),
 ('cat-nutrition','cat-bien-etre-beaute',2,1,'nutrition','Nutrition',10),
 ('cat-beaute-soins','cat-bien-etre-beaute',2,1,'beaute-soins','Beauté et soins esthétiques',20),
 ('cat-professions-juridiques','cat-droit-justice',2,1,'professions-juridiques','Professions juridiques',10),
 ('cat-comptabilite','cat-finance-comptabilite',2,1,'comptabilite','Comptabilité',10),
 ('cat-conseil-entreprise','cat-conseil-management',2,1,'conseil-entreprise','Conseil en entreprise',10),
 ('cat-coaching','cat-coaching-developpement-personnel',2,1,'coaching','Coaching',10),
 ('cat-formation-professionnelle','cat-formation-enseignement',2,1,'formation-professionnelle','Formation professionnelle',10),
 ('cat-enseignement-soutien','cat-formation-enseignement',2,1,'enseignement-soutien','Enseignement et soutien scolaire',20),
 ('cat-langues-traduction','cat-formation-enseignement',2,1,'langues-traduction','Langues et traduction',30),
 ('cat-developpement-logiciel','cat-technologie-numerique',2,1,'developpement-logiciel','Développement web et logiciel',10),
 ('cat-design-graphique','cat-creation-design-communication',2,1,'design-graphique','Design graphique',10),
 ('cat-communication-digitale','cat-creation-design-communication',2,1,'communication-digitale','Communication digitale',20),
 ('cat-photo-video','cat-photo-video-evenementiel',2,1,'photo-video','Photo et vidéo',10),
 ('cat-evenementiel','cat-photo-video-evenementiel',2,1,'evenementiel','Événementiel',20),
 ('cat-architecture','cat-batiment-architecture-immobilier',2,1,'architecture','Architecture',10),
 ('cat-immobilier','cat-batiment-architecture-immobilier',2,1,'immobilier','Immobilier',20),
 ('cat-travaux-batiment','cat-batiment-architecture-immobilier',2,1,'travaux-batiment','Travaux du bâtiment',30),
 ('cat-artisanat','cat-artisanat-services-domicile',2,1,'artisanat','Artisanat',10),
 ('cat-reparation-entretien','cat-artisanat-services-domicile',2,1,'reparation-entretien','Réparation et entretien',20),
 ('cat-mode-style','cat-mode-couture',2,1,'mode-style','Mode et style',10),
 ('cat-couture','cat-mode-couture',2,1,'couture','Couture',20)
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- Niveau 3 : 36 métiers (les 30 de METIERS_SUGGERES + 6 métiers ajoutés pour que chaque domaine ait au moins un métier).
INSERT INTO "explorer_categories" ("id","parent_id","niveau","parent_niveau","slug","libelle","ordre") VALUES
 ('cat-medecin-generaliste','cat-medecine',3,2,'medecin-generaliste','Médecin généraliste',10),
 ('cat-cardiologue','cat-medecine',3,2,'cardiologue','Cardiologue',20),
 ('cat-pediatre','cat-medecine',3,2,'pediatre','Pédiatre',30),
 ('cat-gynecologue','cat-medecine',3,2,'gynecologue','Gynécologue',40),
 ('cat-dentiste','cat-soins-dentaires',3,2,'dentiste','Dentiste',10),
 ('cat-psychologue','cat-sante-mentale',3,2,'psychologue','Psychologue',10),
 ('cat-kinesitherapeute','cat-soins-reeducation',3,2,'kinesitherapeute','Kinésithérapeute',10),
 ('cat-infirmier','cat-soins-reeducation',3,2,'infirmier','Infirmier',20),
 ('cat-sage-femme','cat-soins-reeducation',3,2,'sage-femme','Sage-femme',30),
 ('cat-nutritionniste','cat-nutrition',3,2,'nutritionniste','Nutritionniste',10),
 ('cat-estheticienne','cat-beaute-soins',3,2,'estheticienne','Esthéticienne',10),
 ('cat-coiffeur','cat-beaute-soins',3,2,'coiffeur','Coiffeur',20),
 ('cat-avocat','cat-professions-juridiques',3,2,'avocat','Avocat',10),
 ('cat-notaire','cat-professions-juridiques',3,2,'notaire','Notaire',20),
 ('cat-huissier-de-justice','cat-professions-juridiques',3,2,'huissier-de-justice','Huissier de justice',30),
 ('cat-expert-comptable','cat-comptabilite',3,2,'expert-comptable','Expert-comptable',10),
 ('cat-consultant','cat-conseil-entreprise',3,2,'consultant','Consultant',10),
 ('cat-coach-professionnel','cat-coaching',3,2,'coach-professionnel','Coach professionnel',10),
 ('cat-coach-de-vie','cat-coaching',3,2,'coach-de-vie','Coach de vie',20),
 ('cat-formateur','cat-formation-professionnelle',3,2,'formateur','Formateur',10),
 ('cat-enseignant-particulier','cat-enseignement-soutien',3,2,'enseignant-particulier','Enseignant particulier',10),
 ('cat-traducteur','cat-langues-traduction',3,2,'traducteur','Traducteur',10),
 ('cat-developpeur-web','cat-developpement-logiciel',3,2,'developpeur-web','Développeur web',10),
 ('cat-graphiste','cat-design-graphique',3,2,'graphiste','Graphiste',10),
 ('cat-community-manager','cat-communication-digitale',3,2,'community-manager','Community manager',10),
 ('cat-photographe','cat-photo-video',3,2,'photographe','Photographe',10),
 ('cat-wedding-planner','cat-evenementiel',3,2,'wedding-planner','Wedding planner',10),
 ('cat-architecte','cat-architecture',3,2,'architecte','Architecte',10),
 ('cat-agent-immobilier','cat-immobilier',3,2,'agent-immobilier','Agent immobilier',10),
 ('cat-plombier','cat-travaux-batiment',3,2,'plombier','Plombier',10),
 ('cat-electricien','cat-travaux-batiment',3,2,'electricien','Électricien',20),
 ('cat-macon','cat-travaux-batiment',3,2,'macon','Maçon',30),
 ('cat-menuisier','cat-artisanat',3,2,'menuisier','Menuisier',10),
 ('cat-mecanicien','cat-reparation-entretien',3,2,'mecanicien','Mécanicien',10),
 ('cat-styliste','cat-mode-style',3,2,'styliste','Styliste',10),
 ('cat-couturier','cat-couture',3,2,'couturier','Couturier',10)
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- Synonymes et traductions : 219 termes, chacun rattaché à UNE catégorie (terme_normalise est généré).
INSERT INTO "explorer_synonymes" ("id","categorie_id","terme") VALUES
 ('syn-cda584b216','cat-sante','médical'),
 ('syn-555bf8344c','cat-sante','health'),
 ('syn-969182588c','cat-sante','soins'),
 ('syn-0f2667c4b0','cat-bien-etre-beaute','bien-être'),
 ('syn-b1efb0a80c','cat-bien-etre-beaute','beauté'),
 ('syn-79b41d1e85','cat-bien-etre-beaute','wellness'),
 ('syn-bd273e238d','cat-bien-etre-beaute','beauty'),
 ('syn-fc44f7c540','cat-droit-justice','juridique'),
 ('syn-2fbd4ee396','cat-droit-justice','legal'),
 ('syn-3153383b87','cat-droit-justice','droit'),
 ('syn-57336afd1f','cat-finance-comptabilite','finance'),
 ('syn-26a72de0d0','cat-finance-comptabilite','finances'),
 ('syn-d4c143f004','cat-finance-comptabilite','accounting'),
 ('syn-fa202a546c','cat-conseil-management','conseil'),
 ('syn-d10af457da','cat-conseil-management','management'),
 ('syn-072d5206d0','cat-conseil-management','consulting'),
 ('syn-9c5472ed07','cat-coaching-developpement-personnel','développement personnel'),
 ('syn-586e3b74e6','cat-coaching-developpement-personnel','personal development'),
 ('syn-52d65de3ab','cat-formation-enseignement','éducation'),
 ('syn-c185ddac8b','cat-formation-enseignement','training'),
 ('syn-60cb5b988c','cat-formation-enseignement','enseignement supérieur'),
 ('syn-bdb54e6a4d','cat-technologie-numerique','informatique'),
 ('syn-e0e1d64fda','cat-technologie-numerique','digital'),
 ('syn-74b6652dfb','cat-technologie-numerique','numérique'),
 ('syn-d9f9133fb1','cat-technologie-numerique','tech'),
 ('syn-83ec45960b','cat-technologie-numerique','technology'),
 ('syn-ddb5d5dd3f','cat-creation-design-communication','création'),
 ('syn-979b93285d','cat-creation-design-communication','communication'),
 ('syn-c769c2bd15','cat-creation-design-communication','marketing'),
 ('syn-d51b47fa12','cat-photo-video-evenementiel','événement'),
 ('syn-9fc7556c2d','cat-photo-video-evenementiel','audiovisuel'),
 ('syn-16908b0605','cat-photo-video-evenementiel','events'),
 ('syn-f5355504c5','cat-batiment-architecture-immobilier','construction'),
 ('syn-5137658346','cat-batiment-architecture-immobilier','btp'),
 ('syn-52a4652efb','cat-batiment-architecture-immobilier','real estate'),
 ('syn-8d361d0ecc','cat-artisanat-services-domicile','artisan'),
 ('syn-1ca6297155','cat-artisanat-services-domicile','dépannage'),
 ('syn-a4c1d45db3','cat-artisanat-services-domicile','home services'),
 ('syn-be3429cd7f','cat-mode-couture','vêtements'),
 ('syn-4f4b914d6d','cat-mode-couture','fashion'),
 ('syn-37acf0cb7d','cat-mode-couture','habillement'),
 ('syn-cfda885e14','cat-medecine','médecin'),
 ('syn-91c0d20fe7','cat-medecine','médecine générale'),
 ('syn-1b94ff4d7e','cat-medecine','medical doctor'),
 ('syn-0e7c4435f0','cat-soins-dentaires','dentaire'),
 ('syn-2e7b31d61c','cat-soins-dentaires','dental care'),
 ('syn-d763d42e37','cat-sante-mentale','psychologie'),
 ('syn-3f2458d11c','cat-sante-mentale','mental health'),
 ('syn-ddbaf519bb','cat-soins-reeducation','rééducation'),
 ('syn-2ea1750c6d','cat-soins-reeducation','physiotherapy'),
 ('syn-f0cb509d99','cat-nutrition','alimentation'),
 ('syn-3a46b127e3','cat-nutrition','diététique'),
 ('syn-e321ca4072','cat-beaute-soins','soins esthétiques'),
 ('syn-6f71404316','cat-beaute-soins','beauty care'),
 ('syn-b024f0d47c','cat-professions-juridiques','juriste'),
 ('syn-8983655865','cat-professions-juridiques','legal professions'),
 ('syn-1633796382','cat-comptabilite','expertise comptable'),
 ('syn-ac038def1a','cat-conseil-entreprise','business consulting'),
 ('syn-e5c93a140b','cat-coaching','accompagnement'),
 ('syn-35b3e1fdc9','cat-formation-professionnelle','formation continue'),
 ('syn-6faf177ae2','cat-formation-professionnelle','professional training'),
 ('syn-e7c2f479d0','cat-enseignement-soutien','cours à domicile'),
 ('syn-9753e47463','cat-enseignement-soutien','tutoring'),
 ('syn-b200a5ae1c','cat-langues-traduction','langues'),
 ('syn-f3e334d428','cat-langues-traduction','languages'),
 ('syn-2db851073c','cat-developpement-logiciel','création de site web'),
 ('syn-23be1e1db8','cat-developpement-logiciel','web development'),
 ('syn-f5a64221d2','cat-design-graphique','graphic design'),
 ('syn-d6bf1af91b','cat-design-graphique','identité visuelle'),
 ('syn-9de966076c','cat-communication-digitale','réseaux sociaux'),
 ('syn-3a9fd644d9','cat-communication-digitale','digital communication'),
 ('syn-5ae0c1c8a5','cat-photo-video','photo'),
 ('syn-cfcc3311e2','cat-photo-video','vidéo'),
 ('syn-1b2072547a','cat-photo-video','photography'),
 ('syn-6378835caf','cat-evenementiel','organisation d''événements'),
 ('syn-9113c0925d','cat-evenementiel','event planning'),
 ('syn-afff09bc04','cat-architecture','plans de maison'),
 ('syn-ef7270c418','cat-immobilier','achat immobilier'),
 ('syn-d77258cf82','cat-immobilier','location immobilière'),
 ('syn-010784fe78','cat-travaux-batiment','gros oeuvre'),
 ('syn-7bf74dbd0e','cat-travaux-batiment','rénovation'),
 ('syn-74f3fa31a4','cat-artisanat','travail du bois'),
 ('syn-c2f81623cf','cat-artisanat','craftsmanship'),
 ('syn-f99c52fe02','cat-reparation-entretien','réparation'),
 ('syn-57cb773ae7','cat-reparation-entretien','maintenance'),
 ('syn-ac3d777d87','cat-mode-style','conseil en image'),
 ('syn-7168767675','cat-mode-style','style personnel'),
 ('syn-84163443f0','cat-couture','retouches'),
 ('syn-3ca5e2dc74','cat-couture','sewing'),
 ('syn-a2134561de','cat-medecin-generaliste','docteur'),
 ('syn-5faa93fb07','cat-medecin-generaliste','généraliste'),
 ('syn-194d957dd5','cat-medecin-generaliste','médecin de famille'),
 ('syn-a5de596534','cat-medecin-generaliste','médecin traitant'),
 ('syn-b995cbd1ff','cat-medecin-generaliste','general practitioner'),
 ('syn-f9f16d97c9','cat-medecin-generaliste','doctor'),
 ('syn-0951d7bd6d','cat-cardiologue','cardiologie'),
 ('syn-e8162b6a51','cat-cardiologue','cardiologist'),
 ('syn-326a09065f','cat-cardiologue','médecin du cœur'),
 ('syn-e1a6ecef1b','cat-pediatre','pédiatrie'),
 ('syn-649d571e12','cat-pediatre','pediatrician'),
 ('syn-9dd2f900f7','cat-pediatre','médecin des enfants'),
 ('syn-507535ef3c','cat-gynecologue','gynécologie'),
 ('syn-f5efa10d18','cat-gynecologue','gynecologist'),
 ('syn-58afeeedfb','cat-gynecologue','obstétricien'),
 ('syn-8c11a4b756','cat-dentiste','chirurgien-dentiste'),
 ('syn-c97888ce08','cat-dentiste','chirurgien dentiste'),
 ('syn-0987c1f6e6','cat-dentiste','dentist'),
 ('syn-30f54cbe2c','cat-psychologue','psy'),
 ('syn-672fd8bf84','cat-psychologue','psychothérapeute'),
 ('syn-c7e866dbde','cat-psychologue','psychologist'),
 ('syn-5cbce53e7f','cat-psychologue','thérapeute'),
 ('syn-7d8f773e42','cat-kinesitherapeute','kiné'),
 ('syn-93e0aafe35','cat-kinesitherapeute','physiothérapeute'),
 ('syn-16f83884b0','cat-kinesitherapeute','physiotherapist'),
 ('syn-1e012d932f','cat-kinesitherapeute','physical therapist'),
 ('syn-edea649a7d','cat-infirmier','infirmière'),
 ('syn-ec0453580f','cat-infirmier','soins infirmiers'),
 ('syn-0701aa317d','cat-infirmier','nurse'),
 ('syn-01f53b0cf5','cat-sage-femme','sage femme'),
 ('syn-290e3ffaad','cat-sage-femme','maïeuticien'),
 ('syn-ee14e8dba4','cat-sage-femme','midwife'),
 ('syn-f0aea86dc4','cat-nutritionniste','diététicien'),
 ('syn-e5a497f467','cat-nutritionniste','diététicienne'),
 ('syn-df18f02e51','cat-nutritionniste','nutritionist'),
 ('syn-8c58dba823','cat-nutritionniste','dietitian'),
 ('syn-4c29cb718c','cat-estheticienne','esthéticien'),
 ('syn-2a31efa3b9','cat-estheticienne','institut de beauté'),
 ('syn-9738c2cf91','cat-estheticienne','beautician'),
 ('syn-0084e88c1d','cat-coiffeur','coiffeuse'),
 ('syn-2029dcc3ba','cat-coiffeur','coiffure'),
 ('syn-a7a29fa449','cat-coiffeur','hairdresser'),
 ('syn-9adae9a834','cat-coiffeur','salon de coiffure'),
 ('syn-5a9666e845','cat-avocat','avocate'),
 ('syn-484b2e35ac','cat-avocat','lawyer'),
 ('syn-d91ddf1d5c','cat-avocat','attorney'),
 ('syn-db28ff6a7e','cat-notaire','notary'),
 ('syn-3397fb5132','cat-notaire','étude notariale'),
 ('syn-4a41f317bb','cat-huissier-de-justice','huissier'),
 ('syn-32160046a9','cat-huissier-de-justice','bailiff'),
 ('syn-bab8a32587','cat-huissier-de-justice','commissaire de justice'),
 ('syn-d0da4de413','cat-expert-comptable','expert comptable'),
 ('syn-0230782c66','cat-expert-comptable','comptable'),
 ('syn-56f97f482e','cat-expert-comptable','accountant'),
 ('syn-11aaa8efb4','cat-expert-comptable','chartered accountant'),
 ('syn-da03888b0a','cat-consultant','consultante'),
 ('syn-6a7fd3cf7c','cat-consultant','conseiller'),
 ('syn-6734bf3d40','cat-consultant','business consultant'),
 ('syn-53b75583b9','cat-consultant','freelance consultant'),
 ('syn-f931b13aea','cat-coach-professionnel','coach'),
 ('syn-53932d7cff','cat-coach-professionnel','coach d''entreprise'),
 ('syn-7a01c51f9d','cat-coach-professionnel','coach de carrière'),
 ('syn-1dbd701955','cat-coach-professionnel','career coach'),
 ('syn-35b53c23d2','cat-coach-professionnel','business coach'),
 ('syn-0c56b17fff','cat-coach-de-vie','life coach'),
 ('syn-a3693122db','cat-coach-de-vie','coach personnel'),
 ('syn-a246678c94','cat-coach-de-vie','coach en développement personnel'),
 ('syn-39fa8f9b52','cat-formateur','formatrice'),
 ('syn-2c065aae9f','cat-formateur','trainer'),
 ('syn-e0548cde6b','cat-formateur','animateur de formation'),
 ('syn-371522b2d8','cat-enseignant-particulier','professeur particulier'),
 ('syn-ca424dba31','cat-enseignant-particulier','cours particuliers'),
 ('syn-0b708ca946','cat-enseignant-particulier','répétiteur'),
 ('syn-e5f3eb8671','cat-enseignant-particulier','tuteur'),
 ('syn-1f6f42334e','cat-enseignant-particulier','tutor'),
 ('syn-0dc1b10f31','cat-enseignant-particulier','soutien scolaire'),
 ('syn-86cb0ae5f9','cat-traducteur','traductrice'),
 ('syn-98aebc6427','cat-traducteur','interprète'),
 ('syn-607f2f3099','cat-traducteur','translator'),
 ('syn-d6ff4d5681','cat-traducteur','traduction'),
 ('syn-e2ba243a6b','cat-developpeur-web','développeuse web'),
 ('syn-a1fc60bb85','cat-developpeur-web','développeur'),
 ('syn-9161ab39ec','cat-developpeur-web','web developer'),
 ('syn-0a9cd302a2','cat-developpeur-web','software developer'),
 ('syn-da07865342','cat-developpeur-web','programmeur'),
 ('syn-50a9c7dbf0','cat-developpeur-web','webmaster'),
 ('syn-7d58237ddb','cat-graphiste','graphic designer'),
 ('syn-128dfe8407','cat-graphiste','designer graphique'),
 ('syn-8a9939e52f','cat-graphiste','infographiste'),
 ('syn-c5ca45e8c3','cat-graphiste','logo designer'),
 ('syn-7495c7c236','cat-community-manager','gestionnaire de communauté'),
 ('syn-72ce7397c3','cat-community-manager','social media manager'),
 ('syn-d5601e79e0','cat-community-manager','gestion des réseaux sociaux'),
 ('syn-ab5b03817c','cat-photographe','photographer'),
 ('syn-b18b8b4e39','cat-photographe','reporter photo'),
 ('syn-554621af5b','cat-wedding-planner','organisateur de mariage'),
 ('syn-214cd90ec5','cat-wedding-planner','organisatrice de mariage'),
 ('syn-5db035da1e','cat-wedding-planner','organisateur d''événements'),
 ('syn-b94e39cfac','cat-wedding-planner','event planner'),
 ('syn-c78aa14c32','cat-wedding-planner','mariage'),
 ('syn-618f65b39a','cat-architecte','architect'),
 ('syn-4495f71329','cat-architecte','architecte d''intérieur'),
 ('syn-153bd87f90','cat-architecte','maître d''œuvre'),
 ('syn-af32ce76ac','cat-agent-immobilier','agente immobilière'),
 ('syn-8e1e5eef1d','cat-agent-immobilier','courtier immobilier'),
 ('syn-b562bdd3e5','cat-agent-immobilier','real estate agent'),
 ('syn-104da7bab0','cat-agent-immobilier','agence immobilière'),
 ('syn-98f44a2463','cat-plombier','plombière'),
 ('syn-74d3077c3d','cat-plombier','plumber'),
 ('syn-b085165e73','cat-plombier','plomberie'),
 ('syn-70c72875bf','cat-electricien','électricienne'),
 ('syn-f122aeec44','cat-electricien','electrician'),
 ('syn-e71053df37','cat-electricien','électricité'),
 ('syn-49e0792539','cat-macon','maçonnerie'),
 ('syn-5c29c2e513','cat-macon','mason'),
 ('syn-58df330185','cat-macon','bricklayer'),
 ('syn-b2e5e45b22','cat-menuisier','ébéniste'),
 ('syn-ec571a8460','cat-menuisier','menuiserie'),
 ('syn-8395aa2fa6','cat-menuisier','carpenter'),
 ('syn-2d1434bfe2','cat-mecanicien','mécanicien auto'),
 ('syn-170d6b8952','cat-mecanicien','garagiste'),
 ('syn-bcd8b14bbf','cat-mecanicien','mechanic'),
 ('syn-7d05118d27','cat-mecanicien','réparation automobile'),
 ('syn-0446c59368','cat-styliste','styliste de mode'),
 ('syn-4fd60e2324','cat-styliste','fashion designer'),
 ('syn-42e9aeb687','cat-styliste','créateur de mode'),
 ('syn-51bd9802a0','cat-couturier','couturière'),
 ('syn-696282ad6b','cat-couturier','tailleur'),
 ('syn-acf6b443c5','cat-couturier','tailor'),
 ('syn-141a3bec0a','cat-couturier','couture sur mesure')
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- Villes : 40 villes de 6 pays. Insérées seulement si le pays existe dans `pays` (un pays supprimé par l'administration n'échoue pas la migration).
INSERT INTO "explorer_villes" ("id","pays_code","slug","libelle")
SELECT v."id", v."pays_code", v."slug", v."libelle" FROM (VALUES
 ('ville-cm-douala','CM','douala','Douala'),
 ('ville-cm-yaounde','CM','yaounde','Yaoundé'),
 ('ville-cm-bafoussam','CM','bafoussam','Bafoussam'),
 ('ville-cm-bamenda','CM','bamenda','Bamenda'),
 ('ville-cm-garoua','CM','garoua','Garoua'),
 ('ville-cm-maroua','CM','maroua','Maroua'),
 ('ville-cm-ngaoundere','CM','ngaoundere','Ngaoundéré'),
 ('ville-cm-bertoua','CM','bertoua','Bertoua'),
 ('ville-cm-ebolowa','CM','ebolowa','Ebolowa'),
 ('ville-cm-buea','CM','buea','Buea'),
 ('ville-cm-limbe','CM','limbe','Limbé'),
 ('ville-cm-kribi','CM','kribi','Kribi'),
 ('ville-cm-kumba','CM','kumba','Kumba'),
 ('ville-cm-dschang','CM','dschang','Dschang'),
 ('ville-cm-edea','CM','edea','Edéa'),
 ('ville-ci-abidjan','CI','abidjan','Abidjan'),
 ('ville-ci-bouake','CI','bouake','Bouaké'),
 ('ville-ci-yamoussoukro','CI','yamoussoukro','Yamoussoukro'),
 ('ville-ci-san-pedro','CI','san-pedro','San-Pédro'),
 ('ville-ci-daloa','CI','daloa','Daloa'),
 ('ville-ci-korhogo','CI','korhogo','Korhogo'),
 ('ville-ci-man','CI','man','Man'),
 ('ville-sn-dakar','SN','dakar','Dakar'),
 ('ville-sn-thies','SN','thies','Thiès'),
 ('ville-sn-saint-louis','SN','saint-louis','Saint-Louis'),
 ('ville-sn-touba','SN','touba','Touba'),
 ('ville-sn-kaolack','SN','kaolack','Kaolack'),
 ('ville-sn-ziguinchor','SN','ziguinchor','Ziguinchor'),
 ('ville-sn-mbour','SN','mbour','Mbour'),
 ('ville-ga-libreville','GA','libreville','Libreville'),
 ('ville-ga-port-gentil','GA','port-gentil','Port-Gentil'),
 ('ville-ga-franceville','GA','franceville','Franceville'),
 ('ville-ga-oyem','GA','oyem','Oyem'),
 ('ville-cg-brazzaville','CG','brazzaville','Brazzaville'),
 ('ville-cg-pointe-noire','CG','pointe-noire','Pointe-Noire'),
 ('ville-cg-dolisie','CG','dolisie','Dolisie'),
 ('ville-bj-cotonou','BJ','cotonou','Cotonou'),
 ('ville-bj-porto-novo','BJ','porto-novo','Porto-Novo'),
 ('ville-bj-parakou','BJ','parakou','Parakou'),
 ('ville-bj-abomey-calavi','BJ','abomey-calavi','Abomey-Calavi')
) AS v("id","pays_code","slug","libelle")
WHERE EXISTS (SELECT 1 FROM "pays" p WHERE p."code" = v."pays_code")
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- Variantes d'écriture : 51 termes (le libellé lui-même + écritures avec ou sans tiret, anciens noms). Les accents n'ont pas de ligne propre : terme_normalise les retire.
INSERT INTO "explorer_villes_variantes" ("id","ville_id","pays_code","terme")
SELECT x."id", x."ville_id", x."pays_code", x."terme" FROM (VALUES
 ('var-cm-douala','ville-cm-douala','CM','Douala'),
 ('var-cm-duala','ville-cm-douala','CM','Duala'),
 ('var-cm-yaounde','ville-cm-yaounde','CM','Yaoundé'),
 ('var-cm-bafoussam','ville-cm-bafoussam','CM','Bafoussam'),
 ('var-cm-bamenda','ville-cm-bamenda','CM','Bamenda'),
 ('var-cm-garoua','ville-cm-garoua','CM','Garoua'),
 ('var-cm-maroua','ville-cm-maroua','CM','Maroua'),
 ('var-cm-ngaoundere','ville-cm-ngaoundere','CM','Ngaoundéré'),
 ('var-cm-bertoua','ville-cm-bertoua','CM','Bertoua'),
 ('var-cm-ebolowa','ville-cm-ebolowa','CM','Ebolowa'),
 ('var-cm-buea','ville-cm-buea','CM','Buea'),
 ('var-cm-limbe','ville-cm-limbe','CM','Limbé'),
 ('var-cm-victoria','ville-cm-limbe','CM','Victoria'),
 ('var-cm-kribi','ville-cm-kribi','CM','Kribi'),
 ('var-cm-kumba','ville-cm-kumba','CM','Kumba'),
 ('var-cm-dschang','ville-cm-dschang','CM','Dschang'),
 ('var-cm-dchang','ville-cm-dschang','CM','Dchang'),
 ('var-cm-edea','ville-cm-edea','CM','Edéa'),
 ('var-ci-abidjan','ville-ci-abidjan','CI','Abidjan'),
 ('var-ci-bouake','ville-ci-bouake','CI','Bouaké'),
 ('var-ci-yamoussoukro','ville-ci-yamoussoukro','CI','Yamoussoukro'),
 ('var-ci-yamoussokro','ville-ci-yamoussoukro','CI','Yamoussokro'),
 ('var-ci-san-pedro','ville-ci-san-pedro','CI','San-Pédro'),
 ('var-ci-san_pedro','ville-ci-san-pedro','CI','San Pedro'),
 ('var-ci-daloa','ville-ci-daloa','CI','Daloa'),
 ('var-ci-korhogo','ville-ci-korhogo','CI','Korhogo'),
 ('var-ci-man','ville-ci-man','CI','Man'),
 ('var-sn-dakar','ville-sn-dakar','SN','Dakar'),
 ('var-sn-thies','ville-sn-thies','SN','Thiès'),
 ('var-sn-saint-louis','ville-sn-saint-louis','SN','Saint-Louis'),
 ('var-sn-saint_louis','ville-sn-saint-louis','SN','Saint Louis'),
 ('var-sn-touba','ville-sn-touba','SN','Touba'),
 ('var-sn-kaolack','ville-sn-kaolack','SN','Kaolack'),
 ('var-sn-ziguinchor','ville-sn-ziguinchor','SN','Ziguinchor'),
 ('var-sn-mbour','ville-sn-mbour','SN','Mbour'),
 ('var-ga-libreville','ville-ga-libreville','GA','Libreville'),
 ('var-ga-port-gentil','ville-ga-port-gentil','GA','Port-Gentil'),
 ('var-ga-port_gentil','ville-ga-port-gentil','GA','Port Gentil'),
 ('var-ga-franceville','ville-ga-franceville','GA','Franceville'),
 ('var-ga-oyem','ville-ga-oyem','GA','Oyem'),
 ('var-cg-brazzaville','ville-cg-brazzaville','CG','Brazzaville'),
 ('var-cg-brazza','ville-cg-brazzaville','CG','Brazza'),
 ('var-cg-pointe-noire','ville-cg-pointe-noire','CG','Pointe-Noire'),
 ('var-cg-pointe_noire','ville-cg-pointe-noire','CG','Pointe Noire'),
 ('var-cg-dolisie','ville-cg-dolisie','CG','Dolisie'),
 ('var-bj-cotonou','ville-bj-cotonou','BJ','Cotonou'),
 ('var-bj-porto-novo','ville-bj-porto-novo','BJ','Porto-Novo'),
 ('var-bj-porto_novo','ville-bj-porto-novo','BJ','Porto Novo'),
 ('var-bj-parakou','ville-bj-parakou','BJ','Parakou'),
 ('var-bj-abomey-calavi','ville-bj-abomey-calavi','BJ','Abomey-Calavi'),
 ('var-bj-abomey_calavi','ville-bj-abomey-calavi','BJ','Abomey Calavi')
) AS x("id","ville_id","pays_code","terme")
WHERE EXISTS (SELECT 1 FROM "explorer_villes" e WHERE e."id" = x."ville_id" AND e."pays_code" = x."pays_code")
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- 9. Pays ouverts : voir l'étape 3 (une seule fois, à l'ajout de la colonne).

-- 10. Rétro-remplissage des vitrines EXISTANTES (SQL, idempotent : seules les vitrines sans rattachement sont touchées).
-- Métier : le texte libre `vitrines.metier`, normalisé comme `terme_normalise`, doit être égal au libellé d'un métier ACTIF (niveau 3)
-- ou à un de ses synonymes ; le libellé l'emporte sur un synonyme. Ce qui ne correspond à rien reste sans rattachement (le
-- professionnel le choisira dans le studio) : jamais une devinette. `updated_at` n'est pas modifié.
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
-- (unique par pays : au plus une ville). Sans pays, aucun rattachement.
UPDATE "vitrines" v SET "explorer_ville_id" = e."id"
FROM "explorer_villes_variantes" x JOIN "explorer_villes" e ON e."id" = x."ville_id" AND e."actif"
WHERE v."explorer_ville_id" IS NULL
  AND v."ville" IS NOT NULL
  AND v."pays" = x."pays_code"
  AND x."terme_normalise" = btrim(regexp_replace(lower(f_unaccent(v."ville")), '\s+', ' ', 'g'));

-- ROLLBACK (manuel : drizzle-kit n'a pas de « down »). À exécuter dans une transaction, en tant que propriétaire, AVANT tout retour
-- arrière de 0038 et antérieurs (ordre inverse des migrations). Le garde-fou REFUSE le retour arrière (transaction annulée) si une
-- vitrine a choisi, ouvert, reçu la prévenance ou été exclue d'Explorer (choix, date de prévenance et décision de modération perdus),
-- ou si une visite d'origine `explorer` est enregistrée (l'ancien CHECK de source la refuserait) : exporter d'abord, puis retirer ce
-- garde-fou sous sa responsabilité. PERTE sinon : les quatre catalogues (taxonomie, synonymes, villes, variantes : reconstituables par
-- cette migration), le rattachement métier/ville des vitrines, `explorer_texte`, `pays.explorer_ouvert`, et les e-mails d'Explorer de
-- l'outbox (supprimés : les lignes d'un type retiré refuseraient l'ancien CHECK). Les extensions pg_trgm et unaccent RESTENT installées
-- (inoffensives, peut-être utilisées ailleurs) ; seule la fonction f_unaccent est retirée. Ordre : garde-fou, e-mails, déclencheur,
-- colonnes de `vitrines` (leurs clés étrangères, index et CHECK partent avec), tables (variantes, villes, synonymes, catégories),
-- colonne de `pays`, CHECK de source (ancienne liste, NOT VALID puis VALIDATE), CHECK de l'outbox (listes de 0037, NOT VALID puis
-- VALIDATE), fonction f_unaccent (après les colonnes générées qui l'utilisent), puis le journal drizzle (created_at = valeur « when »
-- de l'idx 39 de meta/_journal.json, soit 1797908240174).
-- BEGIN;
-- DO $$ BEGIN IF EXISTS (SELECT 1 FROM vitrines WHERE explorer_ouvert_le IS NOT NULL OR explorer_choisi_le IS NOT NULL OR explorer_prevenu_le IS NOT NULL OR explorer_exclu_le IS NOT NULL) OR EXISTS (SELECT 1 FROM vues WHERE source = 'explorer') OR EXISTS (SELECT 1 FROM statistiques_jour_sources WHERE source = 'explorer') THEN RAISE EXCEPTION 'rollback 0039 refuse : des vitrines ont choisi, ouvert ou ete exclues d''Explorer, ou des visites explorer existent (exporter puis retirer ce garde-fou)'; END IF; END $$;
-- DELETE FROM emails_transactionnels WHERE type IN ('utilisateur_explorer_prevenance','utilisateur_explorer_exclue','utilisateur_explorer_retablie');
-- DROP TRIGGER IF EXISTS vitrines_explorer_metier_niveau ON vitrines;
-- DROP FUNCTION IF EXISTS vitrines_explorer_metier_niveau();
-- ALTER TABLE vitrines DROP CONSTRAINT IF EXISTS vitrines_explorer_exclusion_check;
-- ALTER TABLE vitrines DROP COLUMN IF EXISTS explorer_texte, DROP COLUMN IF EXISTS explorer_metier_id, DROP COLUMN IF EXISTS explorer_ville_id, DROP COLUMN IF EXISTS explorer_ouvert_le, DROP COLUMN IF EXISTS explorer_choisi_le, DROP COLUMN IF EXISTS explorer_prevenu_le, DROP COLUMN IF EXISTS explorer_exclu_le, DROP COLUMN IF EXISTS explorer_exclusion_motif;
-- DROP TABLE IF EXISTS explorer_villes_variantes;
-- DROP TABLE IF EXISTS explorer_villes;
-- DROP TABLE IF EXISTS explorer_synonymes;
-- DROP TABLE IF EXISTS explorer_categories;
-- ALTER TABLE pays DROP COLUMN IF EXISTS explorer_ouvert;
-- ALTER TABLE statistiques_jour_sources DROP CONSTRAINT IF EXISTS sjs_source_check;
-- ALTER TABLE vues DROP CONSTRAINT IF EXISTS vues_source_check;
-- ALTER TABLE statistiques_jour_sources ADD CONSTRAINT sjs_source_check CHECK (source IN ('direct','interne','google','bing','duckduckgo','yahoo','facebook','instagram','linkedin','twitter','x','youtube','tiktok','whatsapp','telegram','pinterest','reddit','autre')) NOT VALID;
-- ALTER TABLE vues ADD CONSTRAINT vues_source_check CHECK (source IN ('direct','interne','google','bing','duckduckgo','yahoo','facebook','instagram','linkedin','twitter','x','youtube','tiktok','whatsapp','telegram','pinterest','reddit','autre')) NOT VALID;
-- ALTER TABLE statistiques_jour_sources VALIDATE CONSTRAINT sjs_source_check;
-- ALTER TABLE vues VALIDATE CONSTRAINT vues_source_check;
-- ALTER TABLE emails_transactionnels DROP CONSTRAINT IF EXISTS emails_transactionnels_type_check;
-- ALTER TABLE emails_transactionnels DROP CONSTRAINT IF EXISTS emails_transactionnels_occurrence_requise_check;
-- ALTER TABLE emails_transactionnels ADD CONSTRAINT emails_transactionnels_type_check CHECK (type IN ('reservation_professionnel_nouvelle','reservation_visiteur_recue','reservation_visiteur_confirmee','reservation_visiteur_annulee','reservation_visiteur_refusee','demande_professionnel_nouvelle','demande_visiteur_recue','message_professionnel_nouvelle','reservation_visiteur_rappel','utilisateur_resume_hebdo','utilisateur_rappel_journee','abonnement_rappel','paiement_confirme','utilisateur_suspendu','utilisateur_reactive','utilisateur_jours_offerts','utilisateur_depubliee','abonnement_essai_services','abonnement_essai_statistiques','abonnement_essai_constat','abonnement_grace_rappel','abonnement_constat')) NOT VALID;
-- ALTER TABLE emails_transactionnels ADD CONSTRAINT emails_transactionnels_occurrence_requise_check CHECK (type NOT IN ('reservation_visiteur_rappel','utilisateur_resume_hebdo','utilisateur_rappel_journee','abonnement_rappel','abonnement_essai_services','abonnement_essai_statistiques','abonnement_essai_constat','abonnement_grace_rappel','abonnement_constat') OR occurrence <> '') NOT VALID;
-- ALTER TABLE emails_transactionnels VALIDATE CONSTRAINT emails_transactionnels_type_check;
-- ALTER TABLE emails_transactionnels VALIDATE CONSTRAINT emails_transactionnels_occurrence_requise_check;
-- DROP FUNCTION IF EXISTS f_unaccent(text);
-- DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1797908240174; -- when de l'idx 39 de meta/_journal.json
-- COMMIT;
