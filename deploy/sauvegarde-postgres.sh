#!/usr/bin/env bash
# Sauvegarde de la base PostgreSQL du conteneur (D1) : pg_dump au format custom, permissions 600, chiffrement
# facultatif (gpg symétrique), rotation, puis battement lu par l'administration (pnpm sauvegarde:battement).
#
# Usage : ./sauvegarde-postgres.sh
# Variables (défauts) : BRANDSELF_DIR (/opt/brandself)  COMPOSE_PROJET (brandself-test)
#   SAUVEGARDES_DIR ($BRANDSELF_DIR/sauvegardes)  RETENTION_JOURS (14)
#   SAUVEGARDE_PASSPHRASE_FICHIER (vide = pas de chiffrement ; sinon chemin d'un fichier mode 600 contenant la phrase)
#   SAUVEGARDE_BATTEMENT (1 ; 0 = pas de battement : utilisé par deploy-test.sh pour ne pas exécuter le code d'une image non migrée)
# Verrou (flock) partagé entre cron, deploy-test.sh et restaurer-postgres.sh : jamais deux sauvegardes simultanées (attente 10 min).
# Sans phrase de passe, le fichier reste en clair sur disque : mode 600, dossier 700. La copie HORS du serveur est
# à faire séparément (rsync/rclone), un seul disque n'est pas une sauvegarde.
set -euo pipefail

BRANDSELF_DIR="${BRANDSELF_DIR:-/opt/brandself}"
COMPOSE_PROJET="${COMPOSE_PROJET:-brandself-test}"
SAUVEGARDES_DIR="${SAUVEGARDES_DIR:-$BRANDSELF_DIR/sauvegardes}"
RETENTION_JOURS="${RETENTION_JOURS:-14}"
PASSPHRASE_FICHIER="${SAUVEGARDE_PASSPHRASE_FICHIER:-}"
ENV_FICHIER="$BRANDSELF_DIR/.env"
IMAGE_ENV="$BRANDSELF_DIR/etat/image.env"
COMPOSE_FICHIER="$BRANDSELF_DIR/docker-compose.test.yml"

echec() { echo "ECHEC : $1" >&2; exit 1; }
BATTEMENT="${SAUVEGARDE_BATTEMENT:-1}"
mkdir -p "$BRANDSELF_DIR/etat"
exec 9>"$BRANDSELF_DIR/etat/sauvegarde.lock"
flock -w 600 9 || echec "une autre sauvegarde est en cours depuis plus de 10 minutes"
[[ "$RETENTION_JOURS" =~ ^[0-9]+$ ]] || echec "RETENTION_JOURS invalide"
[ -f "$ENV_FICHIER" ] && [ -f "$IMAGE_ENV" ] || echec "$ENV_FICHIER ou $IMAGE_ENV absent"

# IMAGE_TAG : celui de l'environnement (deploy-test.sh) sinon la dernière étiquette saine de image.env. Pour `exec` seul, une valeur
# quelconque suffit à l'interpolation du fichier Compose ; le battement exige une vraie étiquette.
ETIQUETTE_REELLE="${IMAGE_TAG:-$({ grep -E '^IMAGE_TAG=' "$IMAGE_ENV" || true; } | tail -n1 | cut -d= -f2-)}"
export IMAGE_TAG="${ETIQUETTE_REELLE:-sans-etiquette}"
compose() { docker compose -p "$COMPOSE_PROJET" --env-file "$ENV_FICHIER" --env-file "$IMAGE_ENV" -f "$COMPOSE_FICHIER" "$@"; }

umask 077
mkdir -p "$SAUVEGARDES_DIR" && chmod 700 "$SAUVEGARDES_DIR"
HORODATAGE="$(date -u +%Y%m%dT%H%M%SZ)"
CIBLE="$SAUVEGARDES_DIR/brandself-test-$HORODATAGE.dump"
TMP="$CIBLE.partiel"
trap 'rm -f "$TMP" "$TMP.gpg"' EXIT

# pg_dump DANS le conteneur : l'utilisateur et la base viennent de son environnement (aucun mot de passe en argument).
compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$TMP" || echec "pg_dump a échoué"
[ -s "$TMP" ] || echec "sauvegarde vide"
# Lisible par pg_restore (contrôle d'intégrité de l'archive).
compose exec -T postgres pg_restore --list < "$TMP" > /dev/null || echec "archive illisible par pg_restore"

if [ -n "$PASSPHRASE_FICHIER" ]; then
  [ -f "$PASSPHRASE_FICHIER" ] || echec "phrase de passe introuvable"
  [ "$(stat -c %a "$PASSPHRASE_FICHIER")" = "600" ] || echec "$PASSPHRASE_FICHIER doit être en mode 600"
  gpg --batch --yes --pinentry-mode loopback --passphrase-file "$PASSPHRASE_FICHIER" --symmetric --cipher-algo AES256 -o "$TMP.gpg" "$TMP"
  mv "$TMP.gpg" "$CIBLE.gpg"; rm -f "$TMP"
  CIBLE="$CIBLE.gpg"
else
  mv "$TMP" "$CIBLE"
  echo "AVERTISSEMENT : sauvegarde NON chiffrée (SAUVEGARDE_PASSPHRASE_FICHIER absent). Mode 600." >&2
fi
chmod 600 "$CIBLE"
echo "OK    $CIBLE ($(stat -c %s "$CIBLE") octets)"

# Rotation : supprime uniquement nos fichiers au-delà de la rétention.
find "$SAUVEGARDES_DIR" -maxdepth 1 -type f -name 'brandself-test-*.dump*' -mtime "+$RETENTION_JOURS" -print -delete

# Battement : l'administration affiche « dernière sauvegarde » (docs/exploitation-admin.md §12). Non bloquant. Utilise l'image de
# l'étiquette courante : ignoré (BATTEMENT=0, ou aucune étiquette) quand l'image n'est pas celle du schéma en place.
if [ "$BATTEMENT" = "1" ] && [ -n "$ETIQUETTE_REELLE" ]; then
  compose run --rm --no-deps -T worker node node_modules/tsx/dist/cli.mjs scripts/sauvegarde-battement.ts \
    || echo "AVERTISSEMENT : battement non enregistré (la sauvegarde, elle, est faite)" >&2
else
  echo "Battement ignoré (SAUVEGARDE_BATTEMENT=$BATTEMENT, étiquette : ${ETIQUETTE_REELLE:-aucune})."
fi
