// Minimisation (confidentialité) : l'application ne lit de Google que l'e-mail et le profil, à la connexion, et n'appelle
// jamais ses API ensuite. Les jetons OAuth du fournisseur (accès, renouvellement, identité) et leurs échéances ne sont donc
// JAMAIS enregistrés dans la table `accounts`. Importé par server/auth.config.ts (qui ne peut importer que `shared/`).

/** Champs de jeton OAuth d'un compte lié (noms Better Auth), forcés à `null` à chaque écriture. */
export const CHAMPS_JETONS_OAUTH = [
  'accessToken',
  'refreshToken',
  'idToken',
  'accessTokenExpiresAt',
  'refreshTokenExpiresAt',
] as const

export type ChampJetonOauth = (typeof CHAMPS_JETONS_OAUTH)[number]

export type JetonsOauthEffaces = Record<ChampJetonOauth, null>

/** Données à fusionner dans toute écriture de compte lié (création ET mise à jour) : tous les jetons à `null`. */
export function jetonsOauthEffaces(): JetonsOauthEffaces {
  return {
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  }
}
