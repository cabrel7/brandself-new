#!/usr/bin/env bash
# Contrôles d'INDEXATION de https://jesuis.pro (bascule préproduction noindex -> lancement indexable). LECTURE SEULE : uniquement des
# requêtes GET par curl (jamais de POST, aucun identifiant, aucun secret lu ni affiché) ; peut se lancer depuis n'importe quel poste.
# Procédure complète : docs/deploiement-test.md, section « Bascule noindex -> indexable (lancement) ».
#
# Usage : deploy/verifier-lancement.sh <origine> [--attendu indexable|noindex] [--vitrine /nom] [--admin https://admin.hote]
#   <origine>   ex. https://jesuis.pro (https obligatoire, sans chemin)
#   --attendu   état à vérifier (défaut : indexable). `noindex` vérifie l'état actuel de la préproduction ; `indexable`, le lancement.
#   --vitrine   chemin d'une vitrine PUBLIÉE (ex. /dr-cabrel) : mêmes contrôles que / et /tarifs.
#   --admin     origine de l'administration : sans mot de passe, elle doit répondre 401 ou 404 (et jamais indexable).
#
# Contrôles (une ligne OK / ECHEC chacun, tous exécutés ; code de sortie 1 si au moins un ECHEC, 2 si usage invalide) :
#   - toujours : /studio, /connexion, /onboarding, /desabonnement, /mcp (GET seulement), /api/auth/ restent noindex
#     (en-tête X-Robots-Tag ou balise meta robots) ; l'administration répond 401/404.
#   - indexable : /, /tarifs, vitrine = 200, aucun noindex (en-tête ni meta), canonical égal à l'URL demandée ;
#     robots.txt sans « Disallow: / » pour « * » et avec une ligne « Sitemap: https://… » ; ce sitemap répond 200 (redirections suivies)
#     sans noindex.
#   - noindex : / , /tarifs, vitrine = 200 et noindex (en-tête OU meta) ; robots.txt avec « Disallow: / » pour « * ».
set -euo pipefail

ATTENDU="indexable"
ORIGINE=""
VITRINE=""
ADMIN=""

usage() { sed -n '2,20p' "$0" | sed 's/^# \{0,1\}//' >&2; exit 2; }

while [ "$#" -gt 0 ]; do
  case "$1" in
    --attendu) [ "$#" -ge 2 ] || usage; ATTENDU="$2"; shift 2;;
    --vitrine) [ "$#" -ge 2 ] || usage; VITRINE="$2"; shift 2;;
    --admin) [ "$#" -ge 2 ] || usage; ADMIN="$2"; shift 2;;
    -h|--help) usage;;
    -*) echo "Option inconnue : $1" >&2; usage;;
    *) [ -z "$ORIGINE" ] || usage; ORIGINE="$1"; shift;;
  esac
done

[ -n "$ORIGINE" ] || usage
case "$ATTENDU" in indexable|noindex) ;; *) echo "--attendu : indexable ou noindex" >&2; exit 2;; esac
ORIGINE="${ORIGINE%/}"
printf '%s' "$ORIGINE" | grep -Eq '^https://[A-Za-z0-9.-]+(:[0-9]+)?$' || { echo "Origine invalide (https://hote sans chemin) : $ORIGINE" >&2; exit 2; }
if [ -n "$VITRINE" ]; then
  printf '%s' "$VITRINE" | grep -Eq '^/[A-Za-z0-9._~/-]+$' || { echo "--vitrine invalide (ex. /nom) : $VITRINE" >&2; exit 2; }
fi
if [ -n "$ADMIN" ]; then
  ADMIN="${ADMIN%/}"
  printf '%s' "$ADMIN" | grep -Eq '^https://[A-Za-z0-9.-]+(:[0-9]+)?$' || { echo "--admin invalide (https://hote) : $ADMIN" >&2; exit 2; }
fi

# Agent utilisateur propre : n'imite aucun robot (ne fausse pas les statistiques du journal nginx).
CURL=(curl -s --connect-timeout 5 --max-time 20 --max-filesize 5000000 -A "verifier-lancement/1.0")
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
HDR="$TMP/entetes"; BODY="$TMP/corps"
ECHECS=0
CODE=""

ok() { echo "OK    $1"; }
ko() { echo "ECHEC $1"; ECHECS=$((ECHECS + 1)); }
# verif <0|1 (0 = réussi)> <description>
verif() { if [ "$1" -eq 0 ]; then ok "$2"; else ko "$2"; fi; }

# fetch <url> [options curl] : remplit CODE, $HDR (tous les blocs d'en-têtes si -L) et $BODY. Un échec réseau donne CODE=000.
fetch() {
  local url="$1"; shift
  CODE="$("${CURL[@]}" "$@" -o "$BODY" -D "$HDR" -w '%{http_code}' "$url" || true)"
  [ -n "$CODE" ] || CODE="000"
  tr -d '\r' < "$HDR" > "$HDR.n" 2>/dev/null || : > "$HDR.n"
  mv "$HDR.n" "$HDR"
}

# Prédicats sur la dernière réponse.
entete_noindex() { grep -Eiq '^x-robots-tag:.*noindex' "$HDR"; }
meta_noindex() {
  local metas
  metas="$(grep -Eio '<meta[^>]*>' "$BODY" | grep -Ei 'name="?(robots|googlebot)"?' || true)"
  grep -Eiq 'noindex' <<< "$metas"
}
noindex() { entete_noindex || meta_noindex; }
canonical() {
  local c
  c="$(grep -Eio '<link[^>]*>' "$BODY" | grep -Ei 'rel="?canonical"?' | grep -Eio 'href="[^"]*"' | sed -n 1p || true)"
  c="${c#href=\"}"; printf '%s' "${c%\"}"
}

# Page publique : 200 puis, selon l'état attendu, indexable ou noindex.
page_publique() { # <chemin>
  local chemin="$1" url="$ORIGINE$1" c
  fetch "$url"
  verif "$([ "$CODE" = "200" ] && echo 0 || echo 1)" "GET $chemin : code 200 (obtenu $CODE)"
  if [ "$ATTENDU" = "indexable" ]; then
    verif "$(entete_noindex && echo 1 || echo 0)" "GET $chemin : aucun en-tête X-Robots-Tag noindex"
    verif "$(meta_noindex && echo 1 || echo 0)" "GET $chemin : aucune balise meta robots noindex"
    c="$(canonical)"
    if [ -z "$c" ]; then ko "GET $chemin : canonical absent"
    else verif "$([ "$c" = "$url" ] && echo 0 || echo 1)" "GET $chemin : canonical = $url (obtenu $c)"; fi
  else
    verif "$(noindex && echo 0 || echo 1)" "GET $chemin : noindex (en-tête ou meta)"
  fi
}

# Page à ne JAMAIS indexer, quel que soit l'état. Le code HTTP n'est pas contrôlé (200, 404, 405 selon la page).
page_toujours_noindex() { # <chemin>
  local chemin="$1"
  fetch "$ORIGINE$chemin"
  verif "$(noindex && echo 0 || echo 1)" "GET $chemin : noindex (code $CODE ; en-tête ou meta)"
}

echo "=== Indexation de $ORIGINE : état attendu = $ATTENDU ==="

echo "=== 1. Pages publiques ==="
page_publique "/"
page_publique "/tarifs"
if [ -n "$VITRINE" ]; then page_publique "$VITRINE"; fi

echo "=== 2. robots.txt et sitemap ==="
fetch "$ORIGINE/robots.txt"
verif "$([ "$CODE" = "200" ] && echo 0 || echo 1)" "GET /robots.txt : code 200 (obtenu $CODE)"
# « Disallow: / » dans un groupe qui contient « User-agent: * » (commentaires et casse ignorés).
if awk '
  { sub(/\r$/, ""); sub(/#.*/, ""); l = tolower($0); gsub(/^[ \t]+|[ \t]+$/, "", l) }
  l == "" { next }
  l ~ /^user-agent:/ { v = substr(l, 12); gsub(/^[ \t]+/, "", v); if (!prec_ua) star = 0; if (v == "*") star = 1; prec_ua = 1; next }
  { prec_ua = 0 }
  star && l ~ /^disallow:[ \t]*\/[ \t]*$/ { trouve = 1 }
  END { exit (trouve ? 0 : 1) }
' "$BODY"; then DISALLOW_TOUT=1; else DISALLOW_TOUT=0; fi
SITEMAP="$(grep -Ei '^[[:space:]]*sitemap:' "$BODY" | sed -n 1p | sed -E 's/^[^:]*:[[:space:]]*//; s/[[:space:]]+$//' || true)"
if [ "$ATTENDU" = "indexable" ]; then
  verif "$DISALLOW_TOUT" "robots.txt : pas de « Disallow: / » pour « User-agent: * »"
  if printf '%s' "$SITEMAP" | grep -Eiq '^https://'; then
    ok "robots.txt : ligne Sitemap en https ($SITEMAP)"
    fetch "$SITEMAP" -L --max-redirs 3
    verif "$([ "$CODE" = "200" ] && echo 0 || echo 1)" "sitemap : code final 200 après redirections (obtenu $CODE)"
    verif "$(entete_noindex && echo 1 || echo 0)" "sitemap : aucun en-tête X-Robots-Tag noindex"
  else
    ko "robots.txt : ligne « Sitemap: https://… » absente (obtenu « $SITEMAP »)"
  fi
else
  verif "$([ "$DISALLOW_TOUT" -eq 1 ] && echo 0 || echo 1)" "robots.txt : « Disallow: / » présent pour « User-agent: * »"
fi

echo "=== 3. Toujours noindex (quel que soit l'état) ==="
for chemin in /studio /connexion /onboarding /desabonnement /mcp /api/auth/; do
  page_toujours_noindex "$chemin"
done

if [ -n "$ADMIN" ]; then
  echo "=== 4. Administration ($ADMIN) sans mot de passe ==="
  fetch "$ADMIN/admin"
  case "$CODE" in
    401|404) ok "GET $ADMIN/admin sans identifiants : $CODE";;
    *) ko "GET $ADMIN/admin sans identifiants : $CODE (attendu 401 ou 404)";;
  esac
  verif "$(entete_noindex && echo 0 || echo 1)" "administration : en-tête X-Robots-Tag noindex"
fi

echo
if [ "$ECHECS" -gt 0 ]; then
  echo "=== $ECHECS contrôle(s) en ECHEC (état attendu : $ATTENDU) ===" >&2
  exit 1
fi
echo "=== Tous les contrôles réussis (état attendu : $ATTENDU) ==="
