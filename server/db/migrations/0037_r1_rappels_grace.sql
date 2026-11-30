-- R1 (docs/specs/R1-rappels-grace.md §1, décisions D1, D2, D11) : rappels de fin d'abonnement payé et de grâce.
--  1. outbox : deux types d'e-mail de SERVICE (`transactionnel`), `abonnement_grace_rappel` (rappel pendant la grâce, occurrence
--     `G{n}:<expire ISO>`) et `abonnement_constat` (constat de fin d'abonnement payé, occurrence `FIN:<expire ISO>`), ajoutés à
--     emails_transactionnels_type_check (liste COMPLÈTE : les 20 types de 0036 + 2 = 22) ET à
--     emails_transactionnels_occurrence_requise_check (un e-mail replanifiable sans clé d'occurrence ne serait plus idempotent) ;
--  2. configuration_versions : catégorie `rappels` ajoutée à configuration_versions_categorie_check, nouvelle contrainte
--     configuration_versions_rappels_cle_check (la catégorie `rappels` n'a qu'une clé, `abonnement`) et version 1 de départ
--     `r1000000-rappels-abonnement-1` { avantEcheanceJours: [7,3,0], graceApresJours: [1,4] } (= RAPPELS_DEFAUT).
-- INCHANGÉES, à dessein :
--  - emails_transactionnels_categorie_type_check : seuls le résumé hebdomadaire et les deux relances de l'essai (0036) sont
--    `relationnel` ; les deux nouveaux types sont des e-mails de service, `transactionnel`, donc absents de la liste (la
--    contrainte exige `(type IN (...)) = (categorie = 'relationnel')` : un type hors liste ne peut PAS être relationnel).
--  - emails_transactionnels_entite_coherence_check : `abonnement_%` est déjà admis pour l'entité `abonnement` (0020, 0021),
--    les deux types commencent par `abonnement_` ; prouvé par migration-0037-rappels-grace.test.ts (entité `reservation` refusée).
--  - emails_transactionnels_occurrence_check : `^[0-9A-Z:.-]*$`, 32 caractères au plus ; `G7:2026-12-11T23:00:00.000Z` = 27,
--    `G10:...` = 28, `FIN:2026-12-11T23:00:00.000Z` = 28.
--  - index : aucun ajouté. L'unicité `(entite_type, entite_id, type, occurrence)` (emails_transactionnels_entite_evenement_unique)
--    porte déjà l'idempotence des deux types ; le Balayage 2 du planificateur lit `abonnements` par plage sur `expire_le`
--    (index abonnements_expire_le_idx, 0021) ; la lecture de la configuration passe par configuration_versions_active_unique (0032).
-- Fichier drizzle-kit (snapshot meta/0037_snapshot.json et journal générés à partir de shared/db/schema.ts ; les noms de
-- contraintes sont ceux de drizzle-kit : un second `db:generate` doit répondre « No schema changes »). La forme idempotente
-- (DROP CONSTRAINT IF EXISTS, NOT VALID + VALIDATE, donnée avec ON CONFLICT) et le bloc ROLLBACK sont ajoutés à la main. Listes
-- recopiées à l'identique de shared/db/schema.ts ; sources côté application : shared/jobs.ts (TRANSACTIONAL_EMAIL_TYPES),
-- shared/rappels-abonnement.ts (types, catégorie, clé), shared/admin.ts (catégories de version). Garder synchronisées.
-- Verrous : AUCUNE table ni colonne créée, aucun NOT NULL ajouté. Seuls les DROP/ADD CONSTRAINT touchent `configuration_versions` et
-- `emails_transactionnels` : drizzle-kit migrate enveloppe tout dans UNE transaction, le DROP CONSTRAINT prend ACCESS EXCLUSIVE
-- jusqu'au COMMIT et le VALIDATE (scan de la table) se fait sous ce verrou ; le NOT VALID + VALIDATE ne raccourcit rien ici (il
-- reste utile si l'on joue le fichier à la main, hors transaction). Acceptable : l'outbox est purgée par le job
-- notifications-purger et le catalogue compte quelques lignes ; à jouer hors pic. CREATE INDEX CONCURRENTLY : sans objet (aucun index).
-- Isolation : l'outbox est adressée par (entite_type, entite_id) = l'abonnement du compte, jamais lue sans cette clé ; le
-- catalogue `configuration_versions` est GLOBAL (aucun tenant, aucune donnée personnelle). Rien de personnel n'est ajouté.
-- Idempotent : rejouable sans erreur ni perte. La version 1 est insérée avec ON CONFLICT DO NOTHING (une modification faite
-- ensuite par l'administration n'est jamais écrasée, une v1 déjà remplacée n'est pas recréée).
-- 0036 n'est PAS modifiée (déjà jouée, D11). Rejouer 0036 APRÈS 0037 sur une base qui contient la v1 `rappels` ÉCHOUE (le
-- VALIDATE de l'ancienne liste de catégories refuse cette ligne : transaction annulée, rien n'est perdu) ; pour rejouer 0036,
-- exécuter d'abord le ROLLBACK de 0037 ci-dessous, puis 0036, puis 0037.

-- 1. Catégorie de configuration `rappels` (D1), clé unique `abonnement`, version 1 de départ.
ALTER TABLE "configuration_versions" DROP CONSTRAINT IF EXISTS "configuration_versions_categorie_check";--> statement-breakpoint
ALTER TABLE "configuration_versions" DROP CONSTRAINT IF EXISTS "configuration_versions_rappels_cle_check";--> statement-breakpoint
ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_categorie_check" CHECK ("configuration_versions"."categorie" IN ('plan','prix','frais','moyens','essai','rappels')) NOT VALID;--> statement-breakpoint
ALTER TABLE "configuration_versions" ADD CONSTRAINT "configuration_versions_rappels_cle_check" CHECK ("configuration_versions"."categorie" <> 'rappels' OR "configuration_versions"."cle" = 'abonnement') NOT VALID;--> statement-breakpoint
ALTER TABLE "configuration_versions" VALIDATE CONSTRAINT "configuration_versions_categorie_check";--> statement-breakpoint
ALTER TABLE "configuration_versions" VALIDATE CONSTRAINT "configuration_versions_rappels_cle_check";--> statement-breakpoint
-- Valeurs conformes au schéma strict schemaValeursRappels (shared/schemas/admin-versions.ts) : avantEcheanceJours 1 à 5 entiers
-- de 0 à 30, strictement décroissants, écart >= 2 ; graceApresJours 0 à 5 entiers de 1 à 30, strictement croissants, écart >= 2 ;
-- le service de lecture ignorerait toute ligne invalide (repli sur RAPPELS_DEFAUT, qui vaut cette v1). Format repris de 0032 et
-- 0036 : id de 8 à 64 caractères, auteur `systeme`, motif de 5 à 500 caractères, effective_a 2000-01-01 (v1 « depuis toujours »).
INSERT INTO "configuration_versions" ("id","categorie","cle","numero","valeurs","statut","effective_a","motif","cree_par") VALUES
 ('r1000000-rappels-abonnement-1','rappels','abonnement',1,'{"avantEcheanceJours":[7,3,0],"graceApresJours":[1,4]}','active','2000-01-01T00:00:00Z','Calendrier initial des rappels d''abonnement (0037)','systeme')
ON CONFLICT DO NOTHING;--> statement-breakpoint

-- 2. Outbox : les deux e-mails de service de R1 (D2). Liste COMPLÈTE : les 20 types existants (0016, 0017, 0020, 0021, 0029, 0036) + 2.
--    emails_transactionnels_categorie_type_check n'est pas touchée : les deux types sont `transactionnel`.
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
        'abonnement_constat'
      )) NOT VALID;--> statement-breakpoint
ALTER TABLE "emails_transactionnels" ADD CONSTRAINT "emails_transactionnels_occurrence_requise_check" CHECK ("emails_transactionnels"."type" NOT IN ('reservation_visiteur_rappel','utilisateur_resume_hebdo','utilisateur_rappel_journee','abonnement_rappel','abonnement_essai_services','abonnement_essai_statistiques','abonnement_essai_constat','abonnement_grace_rappel','abonnement_constat')
        OR "emails_transactionnels"."occurrence" <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "emails_transactionnels" VALIDATE CONSTRAINT "emails_transactionnels_type_check";--> statement-breakpoint
ALTER TABLE "emails_transactionnels" VALIDATE CONSTRAINT "emails_transactionnels_occurrence_requise_check";

-- ROLLBACK (manuel : drizzle-kit n'a pas de « down »). À exécuter dans une transaction, en tant que propriétaire, AVANT tout
-- retour arrière de 0036 (ordre inverse des migrations). Le garde-fou REFUSE le retour arrière (transaction annulée) si
-- l'administration a créé une version `rappels` après le départ (ou remplacé la v1 : l'historique de configuration serait perdu) :
-- exporter d'abord, puis retirer ce garde-fou sous sa responsabilité. PERTE sinon : les e-mails `abonnement_grace_rappel` et
-- `abonnement_constat` de l'outbox (supprimés : les lignes d'un type retiré refuseraient l'ancien CHECK) et la v1 de
-- configuration `rappels` (le code d'avant R1 ne la lit pas). `configuration_versions` est en ajout seul (déclencheur
-- configuration_versions_proteger : DELETE = 42501) : le retrait des lignes `rappels` désactive ce déclencheur le temps du DELETE,
-- puis le réactive (le DELETE vise TOUTE la catégorie : si le garde-fou est retiré, une ligne `rappels` restante ferait
-- échouer le rétablissement de l'ancien CHECK de catégorie). Ordre : garde-fou, e-mails, versions, CHECK de la configuration
-- (anciennes listes, NOT VALID puis VALIDATE), CHECK de l'outbox (listes de 0036, NOT VALID puis VALIDATE), puis le journal drizzle
-- (created_at = valeur « when » de l'idx 37 de meta/_journal.json, soit 1795550905752).
-- BEGIN;
-- DO $$ BEGIN IF EXISTS (SELECT 1 FROM configuration_versions WHERE categorie = 'rappels' AND (id <> 'r1000000-rappels-abonnement-1' OR statut <> 'active' OR cree_par <> 'systeme')) THEN RAISE EXCEPTION 'rollback 0037 refuse : des versions rappels de l''administration existent (exporter puis retirer ce garde-fou)'; END IF; END $$;
-- DELETE FROM emails_transactionnels WHERE type IN ('abonnement_grace_rappel','abonnement_constat');
-- ALTER TABLE configuration_versions DISABLE TRIGGER configuration_versions_proteger;
-- DELETE FROM configuration_versions WHERE categorie = 'rappels';
-- ALTER TABLE configuration_versions ENABLE TRIGGER configuration_versions_proteger;
-- ALTER TABLE configuration_versions DROP CONSTRAINT IF EXISTS configuration_versions_rappels_cle_check;
-- ALTER TABLE configuration_versions DROP CONSTRAINT IF EXISTS configuration_versions_categorie_check;
-- ALTER TABLE configuration_versions ADD CONSTRAINT configuration_versions_categorie_check CHECK (categorie IN ('plan','prix','frais','moyens','essai')) NOT VALID;
-- ALTER TABLE configuration_versions VALIDATE CONSTRAINT configuration_versions_categorie_check;
-- ALTER TABLE emails_transactionnels DROP CONSTRAINT IF EXISTS emails_transactionnels_type_check;
-- ALTER TABLE emails_transactionnels DROP CONSTRAINT IF EXISTS emails_transactionnels_occurrence_requise_check;
-- ALTER TABLE emails_transactionnels ADD CONSTRAINT emails_transactionnels_type_check CHECK (type IN ('reservation_professionnel_nouvelle','reservation_visiteur_recue','reservation_visiteur_confirmee','reservation_visiteur_annulee','reservation_visiteur_refusee','demande_professionnel_nouvelle','demande_visiteur_recue','message_professionnel_nouvelle','reservation_visiteur_rappel','utilisateur_resume_hebdo','utilisateur_rappel_journee','abonnement_rappel','paiement_confirme','utilisateur_suspendu','utilisateur_reactive','utilisateur_jours_offerts','utilisateur_depubliee','abonnement_essai_services','abonnement_essai_statistiques','abonnement_essai_constat')) NOT VALID;
-- ALTER TABLE emails_transactionnels ADD CONSTRAINT emails_transactionnels_occurrence_requise_check CHECK (type NOT IN ('reservation_visiteur_rappel','utilisateur_resume_hebdo','utilisateur_rappel_journee','abonnement_rappel','abonnement_essai_services','abonnement_essai_statistiques','abonnement_essai_constat') OR occurrence <> '') NOT VALID;
-- ALTER TABLE emails_transactionnels VALIDATE CONSTRAINT emails_transactionnels_type_check;
-- ALTER TABLE emails_transactionnels VALIDATE CONSTRAINT emails_transactionnels_occurrence_requise_check;
-- DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1795550905752; -- when de l'idx 37 de meta/_journal.json
-- COMMIT;
