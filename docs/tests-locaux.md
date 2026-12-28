# Tests en local, avec des services jetables

Pour trouver un échec sur le poste, avant d'envoyer la branche à la CI. Le lanceur (`scripts/e2e-local/lancer.sh`) crée un
PostgreSQL 18 et un Redis **privés**, lance les tests, puis arrête et efface tout, même après un échec ou un Ctrl+C.

Aucun `.env` n'est nécessaire ni créé. S'il en existe un, `drizzle-kit` (migrations) le charge par `dotenv`, sans danger : une
variable déjà posée par le lanceur, `DATABASE_URL` comprise, n'est jamais remplacée. Le PostgreSQL (5432) et le Redis (6379) du système ne sont pas utilisés. Les
variables exportées dans le terminal (clés d'e-mail, de paiement, d'IA) ne sont pas transmises aux tests.

Exception : `vitest.config.ts` charge `.env.test` s'il existe. Les valeurs du lanceur (base, Redis, secrets factices) gagnent
toujours, mais une variable présente seulement dans `.env.test` s'ajoute : en cas d'écart avec la CI, regarder ce fichier.

## Commandes

| Commande | Contenu |
|---|---|
| `pnpm e2e:local e2e/explorer.spec.ts` | Un ou plusieurs fichiers e2e (au moins un), avec le serveur de développement et le worker. |
| `pnpm test:integration:local [fichiers]` | Projet Vitest `integration` : tout, ou les fichiers donnés. |
| `pnpm test:migrations:local [fichiers]` | Projet Vitest `serie` : `migration-*` et `seed-statistiques`. |

Les options de Playwright et de Vitest se placent après les fichiers (`-g "titre"`, `-t "titre"`).

## Voir Explorer rempli : `pnpm demo:local`

Même lanceur, sans test : services privés, migrations, vitrines fictives (`server/db/seed-explorer-demo.ts`), `nuxt dev` et worker.
Quand le message « Démonstration prête » s'affiche, ouvrir http://localhost:3000/explorer. La première visite de chaque autre
page est lente (compilation à la demande). Ctrl+C arrête tout et efface la base et les images (dossier temporaire, jamais le dépôt) :
rien n'est conservé d'un lancement à l'autre.

Tant que la démonstration tourne, les autres commandes de cette page sont refusées (un seul lancement à la fois).

## Prérequis et réglages

PostgreSQL 18 (`postgresql-18`), Redis (`redis-server`), un Chromium de Playwright, et les ports libres. Un seul lancement à la
fois. S'il manque quelque chose, le lanceur s'arrête et dit quoi faire ; il n'installe rien.

| Variable | Défaut | Rôle |
|---|---|---|
| `E2E_PORT_PG` / `E2E_PORT_REDIS` | 15432 / 16379 | Ports des services privés. Rester sous 32768 (au-delà, Linux les prête aux connexions sortantes). |
| `E2E_PG_BIN` | `/usr/lib/postgresql/18/bin`, puis le `PATH` | Dossier des binaires de PostgreSQL 18. |
| `E2E_CHROMIUM_PATH` | détecté | Navigateur imposé. |
| `E2E_RESULTATS_DIR` | effacé à la fin | Dossier où conserver le journal du serveur et les résultats e2e. |
| `TESTS_WORKERS` | 3 | Workers d'intégration (voir `docs/tests.md`). |

Le port 3000 du serveur de développement est fixe (`server/utils/admin.ts`) : arrêter `pnpm dev` avant un e2e.

## Limites

- Un fichier lancé seul n'attrape pas les interactions entre fichiers d'une même partie de la CI (données laissées par un
  autre fichier, compteurs de limite partagés).
- Le navigateur peut différer de celui de la CI : sans la révision attendue, la plus récente du cache est utilisée, et le
  lanceur l'affiche.
- Pas de nouvel essai en local (la CI en accorde un aux e2e) : un test instable échoue ici, il est « flaky » en CI.
- Lint, typecheck, build, `seo-perf` et la suite complète restent vérifiés par la CI.
