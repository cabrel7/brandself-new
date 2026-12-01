#!/usr/bin/env bash
# Déploiement de l'environnement de TEST (D1) : pull de l'image par étiquette, sauvegarde, migration, démarrage, vérification de
# santé, retour arrière automatique vers l'étiquette précédente en cas d'échec.
#
# Usage : ./deploy-test.sh <etiquette> [--oui]
#   <etiquette> : SHA court publié par .github/workflows/image.yml (ex. a1b2c3d). `test` (mobile) est refusée : un
#                 déploiement doit être reproductible et réversible.
#   --oui       : ne demande pas de confirmation (exécution non interactive).
# Configuration par variables d'environnement (valeurs par défaut entre parenthèses) :
#   BRANDSELF_DIR (/opt/brandself)  COMPOSE_PROJET (brandself-test)  APP_PORT_HOTE (3001)
#   ATTENTE_SANTE_S (180)  SAUVEGARDE_AVANT (1 = sauvegarde avant migration)
# Prérequis : docker + plugin compose, $BRANDSELF_DIR/.env (mode 600), $BRANDSELF_DIR/docker-compose.test.yml,
# $BRANDSELF_DIR/docker/relais.conf, et IMAGE (même valeur que `IMAGE` de .github/workflows/image.yml, ex.
# ghcr.io/<proprietaire>/brandself) défini dans $BRANDSELF_DIR/etat/image.env.
#
# ÉTAT : etat/image.env contient IMAGE et IMAGE_TAG = la DERNIÈRE étiquette dont la santé a été constatée (« bonne connue »).
# L'étiquette candidate n'y est écrite QU'APRÈS le succès de /api/health ; pendant le déploiement elle est passée par
# l'environnement (IMAGE_TAG), qui l'emporte sur le fichier. Un échec (pull, sauvegarde, migration, santé) ne touche donc jamais
# l'étiquette connue, qui sert au retour arrière.
# Jamais de secret affiché. Ne touche NI nginx, NI PostgreSQL de l'hôte, NI CD Holding. Un seul déploiement à la fois (flock).
set -euo pipefail

BRANDSELF_DIR="${BRANDSELF_DIR:-/opt/brandself}"
COMPOSE_PROJET="${COMPOSE_PROJET:-brandself-test}"
APP_PORT_HOTE="${APP_PORT_HOTE:-3001}"
ATTENTE_SANTE_S="${ATTENTE_SANTE_S:-180}"
SAUVEGARDE_AVANT="${SAUVEGARDE_AVANT:-1}"
ENV_FICHIER="$BRANDSELF_DIR/.env"
ETAT_DIR="$BRANDSELF_DIR/etat"
IMAGE_ENV="$ETAT_DIR/image.env"
COMPOSE_FICHIER="$BRANDSELF_DIR/docker-compose.test.yml"
SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

usage() { echo "Usage : $0 <etiquette> [--oui]" >&2; exit 2; }
echec() { echo "ECHEC : $1" >&2; exit 1; }

[ "$#" -ge 1 ] || usage
TAG="$1"; CONFIRME=0
[ "${2:-}" = "--oui" ] && CONFIRME=1
[[ "$TAG" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]] || echec "étiquette invalide : $TAG"
[ "$TAG" != "test" ] || echec "l'étiquette mobile « test » est refusée : utiliser le SHA court"

command -v docker >/dev/null || echec "docker absent"
docker compose version >/dev/null 2>&1 || echec "plugin « docker compose » absent"
[ -f "$ENV_FICHIER" ] || echec "$ENV_FICHIER absent (modèle : deploy/env.production.example)"
[ -f "$COMPOSE_FICHIER" ] || echec "$COMPOSE_FICHIER absent"
[ -f "$BRANDSELF_DIR/docker/relais.conf" ] || echec "$BRANDSELF_DIR/docker/relais.conf absent"
[ "$(stat -c %a "$ENV_FICHIER")" = "600" ] || echec "$ENV_FICHIER doit être en mode 600 (chmod 600)"
if grep -q 'CHANGER' "$ENV_FICHIER"; then echec "$ENV_FICHIER contient encore « CHANGER » : le remplir"; fi

mkdir -p "$ETAT_DIR"
# Un seul déploiement (ou restauration) à la fois.
exec 8>"$ETAT_DIR/deploiement.lock"
flock -n 8 || echec "un autre déploiement ou une restauration est en cours"

[ -f "$IMAGE_ENV" ] || echec "$IMAGE_ENV absent : y écrire IMAGE=ghcr.io/<proprietaire>/brandself (minuscules ; même valeur que le workflow)"
if grep -Eq 'CHANGER|<proprietaire>' "$IMAGE_ENV"; then echec "$IMAGE_ENV : renseigner IMAGE"; fi

lire_var() { { grep -E "^$1=" "$IMAGE_ENV" || true; } | tail -n1 | cut -d= -f2-; }
TAG_PRECEDENT="$(lire_var IMAGE_TAG)"
IMAGE="$(lire_var IMAGE)"
[ -n "$IMAGE" ] || echec "IMAGE absent de $IMAGE_ENV"

# Étiquette utilisée par TOUS les appels compose (environnement > --env-file). Exportée : les scripts appelés (sauvegarde)
# interpolent le même fichier Compose.
export IMAGE_TAG="$TAG"
compose() {
  docker compose -p "$COMPOSE_PROJET" --env-file "$ENV_FICHIER" --env-file "$IMAGE_ENV" -f "$COMPOSE_FICHIER" "$@"
}

ecrire_tag() { # ecrire_tag <etiquette> : n'est appelée qu'après constat de santé (écriture atomique)
  local tmp="$IMAGE_ENV.tmp"
  { echo "IMAGE=$IMAGE"; echo "IMAGE_TAG=$1"; } > "$tmp" && mv "$tmp" "$IMAGE_ENV"
}

attendre_sante() { # attend /api/health sur la boucle locale, via le relais (200 attendu)
  local debut; debut="$(date +%s)"
  while :; do
    if curl -fsS --max-time 5 -o /dev/null "http://127.0.0.1:${APP_PORT_HOTE}/api/health"; then return 0; fi
    [ $(( $(date +%s) - debut )) -lt "$ATTENTE_SANTE_S" ] || return 1
    sleep 3
  done
}

echo "=== Déploiement de l'étiquette $TAG (connue et saine : ${TAG_PRECEDENT:-aucune}) ==="
if [ "$CONFIRME" != "1" ]; then
  read -r -p "Déployer $TAG sur le projet $COMPOSE_PROJET ? [o/N] " rep
  [ "$rep" = "o" ] || [ "$rep" = "O" ] || { echo "Abandon."; exit 1; }
fi

# 1. Pull AVANT toute modification : une étiquette inexistante ou un registre inaccessible n'arrête ni ne modifie rien.
compose pull app worker migrate relais \
  || echec "pull impossible (étiquette publiée ? docker login ghcr.io fait si le paquet est privé ?) : rien n'a été modifié"
echo "OK    images tirées"

# 2. Sauvegarde AVANT la migration (le retour arrière d'une migration passe par la restauration). Aucun échec ici ne touche
#    aux conteneurs applicatifs ni à l'étiquette connue. Le battement (qui exécuterait le code de la NOUVELLE image avant la
#    migration) est ignoré : la sauvegarde nocturne l'enregistre.
compose up -d postgres redis
if [ "$SAUVEGARDE_AVANT" = "1" ]; then
  SAUVEGARDE_BATTEMENT=0 "$SCRIPTS_DIR/sauvegarde-postgres.sh" \
    || echec "sauvegarde avant migration échouée : déploiement interrompu avant la migration, rien n'a été modifié (SAUVEGARDE_AVANT=0 pour passer outre, déconseillé)"
fi

retour_arriere() {
  echo "ECHEC du déploiement de $TAG." >&2
  compose logs --tail 40 migrate app worker >&2 || true
  if [ -n "$TAG_PRECEDENT" ]; then
    echo "Retour arrière vers $TAG_PRECEDENT…" >&2
    export IMAGE_TAG="$TAG_PRECEDENT"
    compose up -d app worker relais || true
    if attendre_sante; then
      echo "Retour arrière réussi : $TAG_PRECEDENT répond (etat/image.env inchangé). ATTENTION : si la migration de $TAG avait été" >&2
      echo "appliquée, le schéma est plus récent que le code ; en cas d'incompatibilité, restaurer la sauvegarde (./restaurer-postgres.sh)." >&2
    else
      echo "Le retour arrière ne répond pas non plus : intervention manuelle (docker compose logs)." >&2
    fi
  else
    echo "Aucune étiquette précédente : arrêt de app/worker/relais pour ne rien laisser dans un état inconnu." >&2
    compose stop app worker relais || true
  fi
  exit 1
}

# 3. Migration (service `migrate`, via depends_on) puis démarrage de relais, app et worker.
# `up -d` échoue si `migrate` sort en erreur (service_completed_successfully) : alors app n'est pas recréée.
compose up -d --remove-orphans app worker relais || retour_arriere
echo "OK    migration jouée, conteneurs démarrés"

# 4. Santé : seulement après succès, l'étiquette devient la « bonne connue ».
attendre_sante || retour_arriere
echo "OK    /api/health répond (http://127.0.0.1:${APP_PORT_HOTE})"
ecrire_tag "$TAG"
echo "OK    etat/image.env : IMAGE_TAG=$TAG"

compose ps
echo "=== Déploiement terminé : $TAG. Vérifier : $SCRIPTS_DIR/verifier-test.sh ==="
