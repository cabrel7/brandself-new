-- Confidentialité (minimisation) : les jetons OAuth de Google ne sont plus jamais stockés (hooks `account.create/update.before`
-- de server/auth.config.ts). Cette migration de DONNÉES efface ceux déjà enregistrés par les connexions antérieures.
-- Aucune table, colonne, contrainte ni index. Idempotente (rejouable sans effet). Irréversible à dessein : les jetons ne sont
-- jamais utilisés, il n'y a rien à restaurer. Le compte lié (provider_id, account_id, user_id, scope) est conservé.
UPDATE "accounts"
SET "access_token" = NULL,
    "refresh_token" = NULL,
    "id_token" = NULL,
    "access_token_expires_at" = NULL,
    "refresh_token_expires_at" = NULL
WHERE "provider_id" = 'google'
  AND ("access_token" IS NOT NULL OR "refresh_token" IS NOT NULL OR "id_token" IS NOT NULL
       OR "access_token_expires_at" IS NOT NULL OR "refresh_token_expires_at" IS NOT NULL);
