#!/usr/bin/env bash
# Lance des tests, ou l'application avec des vitrines de démonstration, contre un PostgreSQL et un Redis PRIVÉS et jetables, créés au début et effacés à la fin.
# Aucun `.env` n'est nécessaire ni créé ; le PostgreSQL et le Redis du système ne sont pas utilisés. `drizzle-kit` (migrations) charge `.env` et
# `vitest.config.ts` charge `.env.test` s'ils existent, sans remplacer les valeurs posées ici (DATABASE_URL compris).
#
# Usage (voir docs/tests-locaux.md) :
#   pnpm e2e:local e2e/<fichier>.spec.ts [autres fichiers ou options Playwright]
#   pnpm test:integration:local [fichiers ou options Vitest]
#   pnpm test:migrations:local [fichiers ou options Vitest]
#   pnpm demo:local                 Explorer rempli de vitrines fictives sur http://localhost:3000/explorer, jusqu'à Ctrl+C
#
# Réglages : E2E_PORT_PG, E2E_PORT_REDIS, E2E_PG_BIN, E2E_CHROMIUM_PATH, E2E_RESULTATS_DIR, TESTS_WORKERS.
set -euo pipefail

readonly VERSION_PG=18
# Sous 32768 : au-delà, Linux peut prêter le port à une connexion sortante et le service refuse alors de démarrer, par intermittence.
readonly PORT_PG="${E2E_PORT_PG:-15432}"
readonly PORT_REDIS="${E2E_PORT_REDIS:-16379}"
# Non configurable : le port de développement est fixé dans server/utils/admin.ts (hôte d'administration).
readonly PORT_APP=3000
readonly UTILISATEUR=brandself
# Factice (base jetable, boucle locale) : même valeur que la CI.
readonly MOT_DE_PASSE=brandself
# Doit finir par `_test` : exigé par tests/integration/support/garde-base.ts.
readonly BASE=brandself_test
readonly DELAI_ARRET_S=20
readonly DELAI_REDIS_S=10
readonly LIGNES_JOURNAL=40
readonly URL_DEMO="http://localhost:$PORT_APP/explorer"
readonly DELAI_DEMO_S=300

readonly CODE_USAGE=2 CODE_VERROU=3 CODE_PORT=4 CODE_OUTIL=5 CODE_RACINE=6 CODE_SERVICE=7

DOSSIER_SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RACINE="$(cd "$DOSSIER_SCRIPT/../.." && pwd)"
readonly DOSSIER_SCRIPT RACINE

DONNEES=''
ENFANT=''
PG_BIN=''

info() { printf '[tests locaux] %s\n' "$*"; }
arreter() {
  local code="$1"
  shift
  printf '[tests locaux] ERREUR : %s\n' "$*" >&2
  exit "$code"
}

# --- Vérifications (rien n'est créé avant qu'elles soient toutes passées) ---

verifier_racine() {
  local fichier
  for fichier in package.json playwright.config.ts vitest.config.ts drizzle.config.ts server/db/migrations; do
    [ -e "$RACINE/$fichier" ] || arreter "$CODE_RACINE" "$RACINE n'est pas la racine du dépôt ($fichier introuvable)."
  done
  grep -q '"name": "brandself-app"' "$RACINE/package.json" || arreter "$CODE_RACINE" "$RACINE n'est pas le dépôt brandself-app."
  [ -d "$RACINE/node_modules" ] || arreter "$CODE_RACINE" "Dépendances absentes : lancez « pnpm install »."
}

trouver_postgres() {
  local candidat
  for candidat in "${E2E_PG_BIN:-}" "/usr/lib/postgresql/$VERSION_PG/bin" "$(dirname "$(command -v initdb || echo /absent/initdb)")"; do
    [ -n "$candidat" ] && [ -x "$candidat/initdb" ] && [ -x "$candidat/pg_ctl" ] && [ -x "$candidat/psql" ] || continue
    if [[ "$("$candidat/initdb" --version)" == *" $VERSION_PG."* ]]; then
      PG_BIN="$candidat"
      return
    fi
  done
  arreter "$CODE_OUTIL" "PostgreSQL $VERSION_PG (initdb, pg_ctl, psql) introuvable. Installez-le (sudo apt install postgresql-$VERSION_PG, dépôt apt.postgresql.org si besoin) ou indiquez son dossier avec E2E_PG_BIN."
}

verifier_outils() {
  local outil
  for outil in redis-server redis-cli; do
    command -v "$outil" > /dev/null || arreter "$CODE_OUTIL" "$outil introuvable. Installez-le : sudo apt install redis-server."
  done
  for outil in node flock ss setsid; do
    command -v "$outil" > /dev/null || arreter "$CODE_OUTIL" "$outil introuvable (paquets : nodejs, util-linux, iproute2)."
  done
  if [ "$1" = demo ]; then
    command -v curl > /dev/null || arreter "$CODE_OUTIL" 'curl introuvable. Installez-le : sudo apt install curl.'
  fi
  trouver_postgres
}

verifier_port() {
  local port="$1" role="$2"
  [[ "$port" =~ ^[0-9]+$ ]] || arreter "$CODE_USAGE" "Port $role invalide : « $port »."
  if [ -n "$(ss -ltnH "sport = :$port")" ]; then
    arreter "$CODE_PORT" "Le port $port ($role) est déjà occupé. Voir le processus : ss -ltnp 'sport = :$port'."
  fi
}

# --- Nettoyage (toujours exécuté : succès, échec, Ctrl+C, SIGTERM) ---

# Processus lancés par CE lancement, y compris ceux que Playwright détache dans leur propre groupe : ils portent tous MARQUE.
processus_restants() {
  grep -lzxF "E2E_LOCAL_DONNEES=$DONNEES" /proc/[0-9]*/environ 2> /dev/null | cut -d/ -f3 || true
}

signaler_restants() {
  local pid
  for pid in $(processus_restants); do kill "-$1" "$pid" 2> /dev/null || true; done
}

attendre_fin_restants() {
  local i
  for ((i = 0; i < DELAI_ARRET_S; i++)); do
    [ -n "$(processus_restants)" ] || return 0
    sleep 1
  done
}

nettoyer() {
  local code=$?
  trap '' INT TERM HUP
  trap - EXIT
  set +e
  [ -n "$DONNEES" ] || exit "$code"
  if [ -n "$(processus_restants)" ]; then
    signaler_restants TERM
    attendre_fin_restants
    signaler_restants KILL
  fi
  [ ! -f "$DONNEES/redis.pid" ] || kill -KILL "$(< "$DONNEES/redis.pid")" 2> /dev/null
  [ ! -f "$DONNEES/pg/postmaster.pid" ] || "$PG_BIN/pg_ctl" -D "$DONNEES/pg" -m immediate -w stop > /dev/null 2>&1
  rm -rf -- "$DONNEES" || info "Dossier temporaire non supprimé : $DONNEES"
  info "Services arrêtés, données temporaires supprimées (code $code)."
  exit "$code"
}

interrompre() {
  local code="$1" i
  trap '' INT TERM HUP
  info 'Interruption : arrêt en cours...'
  if [ -n "$ENFANT" ]; then
    # SIGINT au groupe : Playwright et Vitest ferment alors eux-mêmes serveur, navigateur et bases clonées.
    kill -INT -- "-$ENFANT" 2> /dev/null || true
    for ((i = 0; i < DELAI_ARRET_S; i++)); do
      kill -0 "$ENFANT" 2> /dev/null || break
      sleep 1
    done
  fi
  exit "$code"
}

# --- Services privés ---

demarrer_postgres() {
  local journal="$DONNEES/pg.log"
  printf '%s\n' "$MOT_DE_PASSE" > "$DONNEES/mot-de-passe"
  "$PG_BIN/initdb" -D "$DONNEES/pg" -U "$UTILISATEUR" --pwfile="$DONNEES/mot-de-passe" -A scram-sha-256 -E UTF8 --locale=C.UTF-8 \
    > "$journal" 2>&1 || { cat "$journal" >&2; arreter "$CODE_SERVICE" 'initdb a échoué.'; }
  # Base jetable : aucune garantie de durabilité, journaux de transactions bornés (/tmp est souvent en mémoire). UTC comme en CI.
  cat >> "$DONNEES/pg/postgresql.conf" << CONF
port = $PORT_PG
listen_addresses = '127.0.0.1'
unix_socket_directories = ''
timezone = 'UTC'
log_timezone = 'UTC'
fsync = off
synchronous_commit = off
full_page_writes = off
wal_level = minimal
max_wal_senders = 0
min_wal_size = 32MB
max_wal_size = 256MB
CONF
  "$PG_BIN/pg_ctl" -D "$DONNEES/pg" -w -l "$journal" start > /dev/null 9>&- \
    || { cat "$journal" >&2; arreter "$CODE_SERVICE" "PostgreSQL privé : démarrage impossible (journal ci-dessus). « Address already in use » : attendez une minute ou changez E2E_PORT_PG."; }
  PGPASSWORD="$MOT_DE_PASSE" "$PG_BIN/psql" -X -q -h 127.0.0.1 -p "$PORT_PG" -U "$UTILISATEUR" -d postgres -c "CREATE DATABASE $BASE"
}

demarrer_redis() {
  local i
  redis-server --port "$PORT_REDIS" --bind 127.0.0.1 --dir "$DONNEES" --save '' --appendonly no --daemonize yes \
    --pidfile "$DONNEES/redis.pid" --logfile "$DONNEES/redis.log" > /dev/null 9>&-
  for ((i = 0; i < DELAI_REDIS_S * 10; i++)); do
    if [ -s "$DONNEES/redis.pid" ] && [ "$(redis-cli -h 127.0.0.1 -p "$PORT_REDIS" ping 2> /dev/null)" = PONG ]; then return; fi
    sleep 0.1
  done
  cat "$DONNEES/redis.log" >&2 || true
  arreter "$CODE_SERVICE" 'Redis privé : démarrage impossible.'
}

# --- Exécution ---

# Environnement VIERGE : une clé réelle exportée dans le terminal (e-mail, paiement, IA) n'atteint jamais les tests.
# Les valeurs ci-dessous sont factices et reprises de .github/workflows/ci.yml.
ENVIRONNEMENT=()
composer_environnement() {
  local nom index_redis="$1"
  for nom in HOME USER LOGNAME SHELL TERM COLORTERM NO_COLOR FORCE_COLOR XDG_CACHE_HOME XDG_CONFIG_HOME XDG_DATA_HOME \
    PNPM_HOME PLAYWRIGHT_BROWSERS_PATH NODE_OPTIONS TESTS_WORKERS E2E_CHROMIUM_PATH; do
    [ -z "${!nom:-}" ] || ENVIRONNEMENT+=("$nom=${!nom}")
  done
  ENVIRONNEMENT+=(
    "PATH=$PATH"
    LANG=C.UTF-8
    TZ=UTC
    "TMPDIR=$DONNEES/tmp"
    "E2E_LOCAL_DONNEES=$DONNEES"
    NUXT_TELEMETRY_DISABLED=1
    "DATABASE_URL=postgresql://$UTILISATEUR:$MOT_DE_PASSE@127.0.0.1:$PORT_PG/$BASE"
    "REDIS_URL=redis://127.0.0.1:$PORT_REDIS$index_redis"
    NUXT_BETTER_AUTH_SECRET=secret-de-test-au-moins-trente-deux-caracteres
  )
}

# Session séparée : le script reçoit seul Ctrl+C et décide de l'ordre d'arrêt.
lancer_enfant() {
  setsid env -i "${ENVIRONNEMENT[@]}" "$@" < /dev/null 9>&- &
  ENFANT=$!
}

attendre_enfant() {
  local code=0
  wait "$ENFANT" || code=$?
  ENFANT=''
  return "$code"
}

executer() {
  lancer_enfant "$@"
  attendre_enfant
}

executer_en_silence() {
  local libelle="$1" journal="$DONNEES/preparation.log"
  shift
  info "$libelle..."
  executer "$@" > "$journal" 2>&1 || { tail -n "$LIGNES_JOURNAL" "$journal" >&2; arreter "$CODE_SERVICE" "$libelle : échec."; }
}

# Application en développement (modes e2e et demo). Les médias vont dans le dossier temporaire, jamais dans ./storage du dépôt.
composer_environnement_app() {
  composer_environnement ''
  ENVIRONNEMENT+=(
    NODE_ENV=development
    "MEDIAS_DIR=$DONNEES/medias"
    KPAY_API_KEY=kpay_test_ci
    KPAY_SECRET_KEY=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
    KPAY_WEBHOOK_SECRET=secret-webhook-de-test-ci
  )
}

lancer_e2e() {
  local resultats="${E2E_RESULTATS_DIR:-$DONNEES/resultats}" code=0
  mkdir -p "$resultats"
  resultats="$(cd "$resultats" && pwd)"
  composer_environnement_app
  ENVIRONNEMENT+=(
    "E2E_BASE_URL=http://localhost:$PORT_APP"
    "E2E_CAPTURES_DIR=$resultats/captures"
    "E2E_LOCAL_RESULTATS=$resultats"
  )
  executer_en_silence 'Migrations' node node_modules/drizzle-kit/bin.cjs migrate
  executer_en_silence 'Vitrines de démonstration (seed)' node node_modules/tsx/dist/cli.mjs server/db/seed.ts
  info 'Démarrage du serveur de développement (1 à 3 minutes)...'
  executer node_modules/.bin/playwright test -c "$DOSSIER_SCRIPT/playwright.local.config.ts" "$@" || code=$?
  if [ "$code" -ne 0 ] && [ -s "$resultats/serveur.log" ]; then
    info "Échec : $LIGNES_JOURNAL dernières lignes du serveur (E2E_RESULTATS_DIR=<dossier> pour tout conserver)."
    tail -n "$LIGNES_JOURNAL" "$resultats/serveur.log" >&2
  fi
  return "$code"
}

echec_serveur_demo() {
  tail -n "$LIGNES_JOURNAL" "$DONNEES/serveur.log" >&2 || true
  arreter "$CODE_SERVICE" "$1 (dernières lignes du journal ci-dessus)."
}

# Prête quand la page répond 200 : le lien affiché s'ouvre donc sans attendre la compilation de cette page-là.
attendre_demo() {
  local limite=$((SECONDS + DELAI_DEMO_S))
  while ((SECONDS < limite)); do
    kill -0 "$ENFANT" 2> /dev/null || echec_serveur_demo "Le serveur de développement s'est arrêté pendant son démarrage"
    # `-L` : en développement, /explorer redirige vers /explorer/ (dossier public/explorer).
    # En arrière-plan puis `wait` : Ctrl+C agit tout de suite. La variable permet au nettoyage de retrouver ce processus.
    E2E_LOCAL_DONNEES="$DONNEES" curl -fsSL -o /dev/null --max-time "$DELAI_DEMO_S" "$URL_DEMO" 2> /dev/null 9>&- &
    if wait $!; then return; fi
    sleep 1
  done
  echec_serveur_demo "$URL_DEMO ne répond pas après $DELAI_DEMO_S secondes"
}

lancer_demo() {
  composer_environnement_app
  executer_en_silence 'Migrations' node node_modules/drizzle-kit/bin.cjs migrate
  executer_en_silence 'Vitrines de démonstration (seed Explorer)' node node_modules/tsx/dist/cli.mjs server/db/seed-explorer-demo.ts
  info "$(grep -m1 'créé' "$DONNEES/preparation.log" || echo 'Seed terminé.')"
  info 'Démarrage du serveur de développement (1 à 3 minutes)...'
  # Mêmes commandes que playwright.local.config.ts : `--dotenv /dev/null` empêche `nuxt dev` de charger un `.env`.
  lancer_enfant node_modules/.bin/concurrently -k -n app,worker \
    'node_modules/.bin/nuxt dev --dotenv /dev/null' 'node node_modules/tsx/dist/cli.mjs worker/index.ts' > "$DONNEES/serveur.log" 2>&1
  attendre_demo
  # Ctrl+C est la fin normale de ce mode, pas un échec.
  trap 'interrompre 0' INT
  info '------------------------------------------------------------'
  info "Démonstration prête : $URL_DEMO"
  info 'La première visite de chaque autre page est lente (compilation à la demande) ; les suivantes sont rapides.'
  info "Journal du serveur : $DONNEES/serveur.log"
  info 'Ctrl+C pour tout arrêter et tout effacer.'
  info '------------------------------------------------------------'
  attendre_enfant || true
  echec_serveur_demo "Le serveur de développement s'est arrêté"
}

# Les bases (modèle migré, clones par worker) sont préparées par tests/integration/global-setup.ts, comme en CI.
lancer_vitest() {
  local projet="$1"
  shift
  composer_environnement /15
  ENVIRONNEMENT+=(
    RESEND_API_KEY=re_ci_test_non_secret
    'EMAIL_EXPEDITEUR=Brandself <noreply@example.test>'
    NUXT_PUBLIC_SITE_URL=https://ci.example.test
    MEDIAS_CACHE_REFRESH_SECRET=0000000000000000000000000000000000000000000000000000000000ci0001
    ESSAI_EMPREINTE_SECRET=00000000000000000000000000000000000000000000000000000000ci-essai1
  )
  if [ "$projet" = serie ]; then
    # seed-statistiques.test.ts lance `pnpm db:seed` (`node --env-file=.env`) : voir bin/node.
    ENVIRONNEMENT+=("E2E_LOCAL_NODE=$(command -v node)" "PATH=$DOSSIER_SCRIPT/bin:$PATH")
  fi
  executer node_modules/.bin/vitest run --project "$projet" "$@"
}

usage() { arreter "$CODE_USAGE" 'Usage : pnpm e2e:local e2e/<fichier>.spec.ts... | pnpm test:integration:local [fichiers] | pnpm test:migrations:local [fichiers] | pnpm demo:local'; }

main() {
  local mode="${1:-}"
  [ $# -eq 0 ] || shift
  case "$mode" in
    e2e) [ $# -ge 1 ] || usage ;;
    integration | migrations) ;;
    demo) [ $# -eq 0 ] || usage ;;
    *) usage ;;
  esac

  verifier_racine
  verifier_outils "$mode"
  exec 9> "${XDG_RUNTIME_DIR:-/tmp}/brandself-tests-locaux-$(id -u).lock"
  flock -n 9 || arreter "$CODE_VERROU" 'Un autre lancement local est en cours : attendez sa fin.'
  verifier_port "$PORT_PG" 'PostgreSQL privé, E2E_PORT_PG'
  verifier_port "$PORT_REDIS" 'Redis privé, E2E_PORT_REDIS'
  [[ "$mode" != e2e && "$mode" != demo ]] || verifier_port "$PORT_APP" 'serveur de développement, non configurable'

  trap nettoyer EXIT
  trap 'interrompre 130' INT
  trap 'interrompre 143' TERM
  trap 'interrompre 129' HUP
  DONNEES="$(mktemp -d -t brandself-tests-XXXXXXXX)"
  mkdir "$DONNEES/tmp"
  cd "$RACINE"
  info "PostgreSQL privé (port $PORT_PG) et Redis privé (port $PORT_REDIS)."
  demarrer_postgres
  demarrer_redis

  case "$mode" in
    e2e) lancer_e2e "$@" ;;
    demo) lancer_demo ;;
    integration) lancer_vitest integration "$@" ;;
    migrations) lancer_vitest serie "$@" ;;
  esac
}

main "$@"
