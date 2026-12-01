#!/usr/bin/env bash
# Restauration de la base de TEST depuis une sauvegarde (D1). DESTRUCTIF : la base active est REMPLACÉE (conservée sous un autre nom).
#
# Usage : ./restaurer-postgres.sh <fichier .dump ou .dump.gpg> [--oui]
# Méthode (la base active n'est jamais modifiée tant que la restauration n'a pas réussi) :
#   1. confirmation : saisie du nom de la base ET de l'étiquette d'image qui sera relancée ;
#   2. sauvegarde de sécurité de l'état actuel ;
#   3. restauration dans une base NEUVE `<POSTGRES_DB>_restauration` (pg_restore --exit-on-error) : à la moindre erreur, la base
#      neuve est supprimée et RIEN d'autre n'a bougé (app/worker tournent toujours) ;
#   4. arrêt de app/worker/relais, coupure des connexions, puis échange des noms dans UNE transaction :
#      base active -> `<POSTGRES_DB>_avant_<horodatage>` ; base restaurée -> `<POSTGRES_DB>` ;
#   5. redémarrage (`up -d` rejoue le service `migrate` de l'étiquette affichée : il applique ce qui manque au schéma restauré).
# L'ancienne base reste disponible sous son nouveau nom jusqu'à suppression manuelle (commande affichée à la fin).
# Variables : BRANDSELF_DIR (/opt/brandself)  COMPOSE_PROJET (brandself-test)  SAUVEGARDE_PASSPHRASE_FICHIER (si .gpg)
set -euo pipefail

BRANDSELF_DIR="${BRANDSELF_DIR:-/opt/brandself}"
COMPOSE_PROJET="${COMPOSE_PROJET:-brandself-test}"
PASSPHRASE_FICHIER="${SAUVEGARDE_PASSPHRASE_FICHIER:-}"
ENV_FICHIER="$BRANDSELF_DIR/.env"
ETAT_DIR="$BRANDSELF_DIR/etat"
IMAGE_ENV="$ETAT_DIR/image.env"
COMPOSE_FICHIER="$BRANDSELF_DIR/docker-compose.test.yml"
SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echec() { echo "ECHEC : $1" >&2; exit 1; }
[ "$#" -ge 1 ] || { echo "Usage : $0 <fichier> [--oui]" >&2; exit 2; }
FICHIER="$1"; CONFIRME=0; [ "${2:-}" = "--oui" ] && CONFIRME=1
[ -f "$FICHIER" ] && [ -s "$FICHIER" ] || echec "fichier introuvable ou vide"
[ -f "$ENV_FICHIER" ] && [ -f "$IMAGE_ENV" ] || echec "$ENV_FICHIER ou $IMAGE_ENV absent"

mkdir -p "$ETAT_DIR"
exec 8>"$ETAT_DIR/deploiement.lock"
flock -n 8 || echec "un déploiement ou une restauration est en cours"

lire() { { grep -E "^$2=" "$1" || true; } | tail -n1 | cut -d= -f2-; }
NOM_BASE="$(lire "$ENV_FICHIER" POSTGRES_DB)"
UTILISATEUR="$(lire "$ENV_FICHIER" POSTGRES_USER)"
TAG="$(lire "$IMAGE_ENV" IMAGE_TAG)"
[[ "$NOM_BASE" =~ ^[a-z][a-z0-9_]{0,40}$ ]] || echec "POSTGRES_DB absent ou invalide dans $ENV_FICHIER (minuscules, chiffres, _)"
[ -n "$UTILISATEUR" ] || echec "POSTGRES_USER absent de $ENV_FICHIER"
[ -n "$TAG" ] || echec "aucune étiquette saine dans $IMAGE_ENV (IMAGE_TAG) : relancer d'abord ./deploy-test.sh"
export IMAGE_TAG="$TAG"
HORODATAGE="$(date -u +%Y%m%d%H%M%S)"
BASE_NEUVE="${NOM_BASE}_restauration"
BASE_AVANT="${NOM_BASE}_avant_${HORODATAGE}"

compose() { docker compose -p "$COMPOSE_PROJET" --env-file "$ENV_FICHIER" --env-file "$IMAGE_ENV" -f "$COMPOSE_FICHIER" "$@"; }
# psql d'administration (base `postgres`), nom de base validé ci-dessus : aucun risque d'injection.
psql_admin() { compose exec -T postgres psql -U "$UTILISATEUR" -d postgres -v ON_ERROR_STOP=1 -q "$@"; }

umask 077
TMP_CLAIR="$(mktemp "$ETAT_DIR/restauration.XXXXXX")"
trap 'rm -f "$TMP_CLAIR"' EXIT
case "$FICHIER" in
  *.gpg)
    [ -f "$PASSPHRASE_FICHIER" ] || echec "fichier chiffré : SAUVEGARDE_PASSPHRASE_FICHIER requis"
    gpg --batch --yes --pinentry-mode loopback --passphrase-file "$PASSPHRASE_FICHIER" -d -o "$TMP_CLAIR" "$FICHIER" ;;
  *) cp "$FICHIER" "$TMP_CLAIR" ;;
esac
compose up -d postgres >/dev/null
compose exec -T postgres pg_restore --list < "$TMP_CLAIR" > /dev/null || echec "archive illisible : restauration annulée, base intacte"

echo "Restaurer $FICHIER :"
echo "  - la base « $NOM_BASE » sera remplacée (l'actuelle est conservée sous « $BASE_AVANT ») ;"
echo "  - app, worker et relais seront relancés avec l'étiquette d'image « $TAG » (le service migrate sera rejoué)."
if [ "$CONFIRME" != "1" ]; then
  read -r -p "Saisir le nom de la base pour confirmer : " saisie
  [ "$saisie" = "$NOM_BASE" ] || { echo "Abandon."; exit 1; }
  read -r -p "Saisir l'étiquette d'image affichée pour confirmer : " saisie
  [ "$saisie" = "$TAG" ] || { echo "Abandon."; exit 1; }
fi

echo "--- Sauvegarde de sécurité de l'état actuel ---"
SAUVEGARDE_BATTEMENT=0 "$SCRIPTS_DIR/sauvegarde-postgres.sh" || echec "sauvegarde de sécurité impossible : restauration annulée"

echo "--- Restauration dans une base neuve ($BASE_NEUVE) ---"
psql_admin -c "DROP DATABASE IF EXISTS \"$BASE_NEUVE\"" -c "CREATE DATABASE \"$BASE_NEUVE\""
if ! compose exec -T postgres pg_restore -U "$UTILISATEUR" -d "$BASE_NEUVE" --no-owner --exit-on-error < "$TMP_CLAIR"; then
  psql_admin -c "DROP DATABASE IF EXISTS \"$BASE_NEUVE\"" || true
  echec "pg_restore a échoué : base neuve supprimée, base active INCHANGÉE, app/worker non interrompus"
fi
echo "OK    archive restaurée dans $BASE_NEUVE"

echo "--- Échange des bases ---"
compose stop app worker relais
# Une seule chaîne `-c` = un seul message simple = UNE transaction : les deux renommages réussissent ou échouent ensemble.
psql_admin -c "
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('$NOM_BASE', '$BASE_NEUVE') AND pid <> pg_backend_pid();
ALTER DATABASE \"$NOM_BASE\" RENAME TO \"$BASE_AVANT\";
ALTER DATABASE \"$BASE_NEUVE\" RENAME TO \"$NOM_BASE\";" > /dev/null \
  || { echo "ECHEC de l'échange : la base active n'a pas changé de nom. Relancer : IMAGE_TAG=$TAG docker compose ... up -d app worker relais" >&2; exit 1; }
echo "OK    « $NOM_BASE » = base restaurée ; ancienne base conservée : $BASE_AVANT"

compose up -d app worker relais
echo "=== Restauration terminée. Vérifier : $SCRIPTS_DIR/verifier-test.sh ==="
echo "Quand tout est validé, supprimer l'ancienne base :"
echo "  docker compose -p $COMPOSE_PROJET --env-file $ENV_FICHIER --env-file $IMAGE_ENV -f $COMPOSE_FICHIER exec -T postgres psql -U $UTILISATEUR -d postgres -c 'DROP DATABASE \"$BASE_AVANT\"'"
