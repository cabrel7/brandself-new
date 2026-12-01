#!/usr/bin/env bash
# Contrôles post-déploiement de l'environnement de TEST (D1). LECTURE SEULE : requêtes HTTP, `ss`, `docker compose port`,
# `systemctl is-active` ; ne modifie rien, en particulier jamais CD Holding. Code de sortie non nul au premier échec.
#
# Usage : ./verifier-test.sh
# Variables (défauts) : SITE_HOTE (jesuis.komerce.store)  ADMIN_HOTE (admin-jesuis.komerce.store)
#   APP_PORT_HOTE (3001)  CD_HOLDING_PORT (3000)  CD_HOLDING_SERVICE (cd-holding)
#   BRANDSELF_DIR (/opt/brandself)  COMPOSE_PROJET (brandself-test)
#   TEST_BASIC_UTILISATEUR / TEST_BASIC_MOT_DE_PASSE : facultatifs ; sans eux, les contrôles authentifiés sont sautés
#   (affichés « SAUTE », jamais comptés comme réussis). Le mot de passe est transmis à curl par un fichier de configuration
#   temporaire (mode 600), jamais en argument visible dans `ps`.
set -euo pipefail

SITE_HOTE="${SITE_HOTE:-jesuis.komerce.store}"
ADMIN_HOTE="${ADMIN_HOTE:-admin-jesuis.komerce.store}"
APP_PORT_HOTE="${APP_PORT_HOTE:-3001}"
CD_HOLDING_PORT="${CD_HOLDING_PORT:-3000}"
CD_HOLDING_SERVICE="${CD_HOLDING_SERVICE:-cd-holding}"
BRANDSELF_DIR="${BRANDSELF_DIR:-/opt/brandself}"
COMPOSE_PROJET="${COMPOSE_PROJET:-brandself-test}"
CURL=(curl -s --connect-timeout 5 --max-time 15)

echec() { echo "ECHEC : $1" >&2; exit 1; }
ok() { echo "OK    $1"; }
saute() { echo "SAUTE $1"; }

code() { "${CURL[@]}" -o /dev/null -w '%{http_code}' "$@"; }
attendre_code() { # attendre_code <attendu> <description> <args curl...>
  local attendu="$1" desc="$2"; shift 2
  local obtenu; obtenu="$(code "$@")"
  [ "$obtenu" = "$attendu" ] || echec "$desc : $obtenu (attendu $attendu)"
  ok "$desc -> $obtenu"
}

AUTH=()
if [ -n "${TEST_BASIC_UTILISATEUR:-}" ] && [ -n "${TEST_BASIC_MOT_DE_PASSE:-}" ]; then
  umask 077
  CFG="$(mktemp)"; trap 'rm -f "$CFG"' EXIT
  # Fichier de configuration curl : valeur entre guillemets, `\` et `"` échappés (sinon un mot de passe en contenant casserait la ligne).
  echapper() { local v="${1//\\/\\\\}"; v="${v//\"/\\\"}"; printf '%s' "$v"; }
  printf 'user = "%s:%s"\n' "$(echapper "$TEST_BASIC_UTILISATEUR")" "$(echapper "$TEST_BASIC_MOT_DE_PASSE")" > "$CFG"
  AUTH=(-K "$CFG")
fi

echo "=== 1. Application (boucle locale) ==="
attendre_code 200 "GET http://127.0.0.1:$APP_PORT_HOTE/api/health" "http://127.0.0.1:$APP_PORT_HOTE/api/health"

echo "=== 2. Via nginx (HTTPS) ==="
attendre_code 200 "GET https://$SITE_HOTE/api/health (sans Basic : exception voulue)" "https://$SITE_HOTE/api/health"
attendre_code 401 "GET https://$SITE_HOTE/ sans identifiants" "https://$SITE_HOTE/"
attendre_code 401 "GET https://$ADMIN_HOTE/admin sans identifiants" "https://$ADMIN_HOTE/admin"
attendre_code 301 "GET http://$SITE_HOTE/ redirige vers HTTPS" "http://$SITE_HOTE/"
attendre_code 301 "GET http://$ADMIN_HOTE/admin redirige vers HTTPS" "http://$ADMIN_HOTE/admin"
# Webhooks : derrière Basic tant que les paiements sont désactivés (voir jesuis-komerce.conf.example) : 401 attendu.
# À inverser (200/4xx applicatif sans WWW-Authenticate) le jour où la location sera exemptée.
attendre_code 401 "POST https://$SITE_HOTE/api/webhooks/kpay sans identifiants (derrière Basic, paiements désactivés)" -X POST "https://$SITE_HOTE/api/webhooks/kpay"

if [ "${#AUTH[@]}" -gt 0 ]; then
  attendre_code 200 "GET https://$SITE_HOTE/ avec Basic" "${AUTH[@]}" "https://$SITE_HOTE/"
  # Hôtes séparés : l'administration n'existe pas sur le site, et inversement.
  attendre_code 404 "GET https://$SITE_HOTE/admin (absent de l'hôte public)" "${AUTH[@]}" "https://$SITE_HOTE/admin"
  attendre_code 404 "GET https://$SITE_HOTE/api/admin/session" "${AUTH[@]}" "https://$SITE_HOTE/api/admin/session"
  attendre_code 404 "POST https://$SITE_HOTE/api/auth/admin/set-role" "${AUTH[@]}" -X POST "https://$SITE_HOTE/api/auth/admin/set-role"
  attendre_code 404 "GET https://$ADMIN_HOTE/studio (hors liste blanche)" "${AUTH[@]}" "https://$ADMIN_HOTE/studio"
  attendre_code 404 "GET https://$ADMIN_HOTE/robots.txt (hors liste blanche)" "${AUTH[@]}" "https://$ADMIN_HOTE/robots.txt"
  attendre_code 302 "GET https://$ADMIN_HOTE/ redirige vers /admin" "${AUTH[@]}" "https://$ADMIN_HOTE/"

  echo "=== 3. En-têtes de sécurité ==="
  for hote in "$SITE_HOTE" "$ADMIN_HOTE"; do
    ENT="$("${CURL[@]}" "${AUTH[@]}" -o /dev/null -D - "https://$hote/" | tr -d '\r')"
    for motif in '^strict-transport-security:' '^x-content-type-options: *nosniff' '^referrer-policy:' '^x-frame-options:' '^x-robots-tag:.*noindex'; do
      printf '%s\n' "$ENT" | grep -iq "$motif" || echec "$hote : en-tête absent ($motif)"
    done
    if printf '%s\n' "$ENT" | grep -iq '^strict-transport-security:.*includesubdomains'; then
      echec "$hote : HSTS includeSubDomains interdit (autres sous-domaines de komerce.store ailleurs)"
    fi
    if printf '%s\n' "$ENT" | grep -iq '^server: *nginx/'; then echec "$hote : version de nginx divulguée (server_tokens)"; fi
    ok "$hote : en-têtes de sécurité"
  done
  # Le robots.txt de l'environnement de test interdit l'indexation.
  "${CURL[@]}" "${AUTH[@]}" "https://$SITE_HOTE/robots.txt" | grep -Eqi '^disallow: */?$|^disallow: */' || echec "robots.txt sans Disallow (NUXT_PUBLIC_SITE_ENV=staging ?)"
  ok "robots.txt : Disallow présent"
else
  saute "contrôles authentifiés (définir TEST_BASIC_UTILISATEUR et TEST_BASIC_MOT_DE_PASSE) : séparation des hôtes, en-têtes, robots"
fi

echo "=== 4. Exposition réseau ==="
LISTEN="$(ss -ltnH)"
# Redis : aucun écouteur 6379 sur l'hôte (CD Holding n'en a pas ; les nôtres sont internes à Docker).
if printf '%s\n' "$LISTEN" | awk '{print $4}' | grep -Eq '[:.]6379$'; then echec "un écouteur 6379 (Redis) existe sur l'hôte"; fi
ok "Redis non exposé sur l'hôte"
# PostgreSQL : le 5432 de l'hôte (CD Holding) doit rester en boucle locale ; notre conteneur ne publie rien.
if printf '%s\n' "$LISTEN" | awk '{print $4}' | grep -E '[:.]5432$' | grep -Evq '^(127\.0\.0\.1|\[::1\]|::1):5432$'; then
  echec "PostgreSQL écoute ailleurs que sur la boucle locale"
fi
ok "PostgreSQL : écouteurs 5432 limités à la boucle locale"
if command -v docker >/dev/null && [ -f "$BRANDSELF_DIR/docker-compose.test.yml" ]; then
  PORTS="$(docker ps --filter "label=com.docker.compose.project=$COMPOSE_PROJET" --format '{{.Names}} {{.Ports}}')"
  # Seule publication admise : 127.0.0.1:<APP_PORT_HOTE>->8080.
  printf '%s\n' "$PORTS" | grep -Eq '0\.0\.0\.0:|\[::\]:' && echec "un conteneur $COMPOSE_PROJET publie un port sur toutes les interfaces"
  ok "aucun port publié hors 127.0.0.1 par $COMPOSE_PROJET"
else
  saute "inspection Docker (docker absent ou $BRANDSELF_DIR/docker-compose.test.yml absent)"
fi
printf '%s\n' "$LISTEN" | awk '{print $4}' | grep -Eq "^127\.0\.0\.1:$APP_PORT_HOTE$" || echec "rien n'écoute sur 127.0.0.1:$APP_PORT_HOTE"
if printf '%s\n' "$LISTEN" | awk '{print $4}' | grep -E "[:.]$APP_PORT_HOTE$" | grep -Evq "^127\.0\.0\.1:$APP_PORT_HOTE$"; then echec "le port $APP_PORT_HOTE est exposé hors 127.0.0.1"; fi
ok "127.0.0.1:$APP_PORT_HOTE seulement"

echo "=== 5. CD Holding (lecture seule : ne doit JAMAIS être modifié) ==="
CD_CODE="$(code "http://127.0.0.1:$CD_HOLDING_PORT/")"
case "$CD_CODE" in 000|5??) echec "CD Holding ne répond pas correctement sur 127.0.0.1:$CD_HOLDING_PORT ($CD_CODE)";; esac
ok "CD Holding répond sur 127.0.0.1:$CD_HOLDING_PORT ($CD_CODE)"
if command -v systemctl >/dev/null; then
  [ "$(systemctl is-active "$CD_HOLDING_SERVICE" || true)" = "active" ] || echec "service $CD_HOLDING_SERVICE non actif"
  ok "service $CD_HOLDING_SERVICE actif"
fi

echo "=== Vérification terminée : tout est conforme ==="
