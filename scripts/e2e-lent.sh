#!/usr/bin/env bash
# e2e avec un faux serveur ralenti : trouve les tests qui lisent l'écran avant l'arrivée des données
# (méthode et corrections : docs/tech/ci-etapes-rouges.md). Serveurs de dev lancés (apps/web/e2e/README.md).
# Usage : bash scripts/e2e-lent.sh [part] [parts]        ex. « 1 4 » : le premier quart des tests
#   FAKE_LATENCY_MS  retard de chaque réponse, 800 ms par défaut
#   LISTE=1          affiche les tests de la part sans les lancer
set -uo pipefail
part=${1:-1}
parts=${2:-1}
export FAKE_LATENCY_MS=${FAKE_LATENCY_MS:-800}
cd "$(dirname "$0")/../apps/web" || exit 1

# Hors du passage lent : balayages de toutes les pages (une heure et plus à ce rythme, ils mesurent des styles), et
# cloche-build, qui demande une version construite et ralentit lui-même le réseau.
horsliste=" a11y boutons-natifs champs-focus cloche-build contraste-sombre controles-natifs defilement-horizontal espacements infobulles "

i=0
total=0
echecs=()
while read -r f; do
  nom=$(basename "$f" .e2e.cjs)
  [[ "$horsliste" == *" $nom "* ]] && continue
  i=$((i + 1))
  [ $(((i - 1) % parts + 1)) -eq "$part" ] || continue
  total=$((total + 1))
  if [ -n "${LISTE:-}" ]; then
    echo "$nom"
    continue
  fi
  echo "::group::$f"
  rc=0
  timeout 600 node "$f" < /dev/null 2>&1 | tee /tmp/e2e-lent.log || rc=$?
  echo "::endgroup::"
  if [ "$rc" -ne 0 ]; then
    grep -iE '^not ok|waiting for' /tmp/e2e-lent.log | sort -u | head -5
    echo "::error title=e2e lent en échec::$nom (rc=$rc)"
    echecs+=("$nom (rc=$rc)")
  fi
done < <(grep -l fake-supabase e2e/*.e2e.cjs)

[ -n "${LISTE:-}" ] && exit 0
resume=${GITHUB_STEP_SUMMARY:-/dev/stdout}
if [ "${#echecs[@]}" -gt 0 ]; then
  {
    echo "## Passage lent, part $part : ${#echecs[@]} test(s) en échec sur $total"
    printf -- '- `%s`\n' "${echecs[@]}"
  } >> "$resume"
  exit 1
fi
echo "## Passage lent, part $part : les $total tests passent" >> "$resume"
