#!/bin/bash
# commit-feuille.sh <nom> : pose la découpe, contrôle les preuves et le garde, enregistre un commit
W=/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad/css; R=/home/user/FlowDSIML
IFS='|' read -r n path title pre sub near < <(grep "^$1|" $W/sheets.txt)
cd $R; [ -n "$REPRISE" ] || [ -z "$(git status --short)" ] || { echo "arbre de travail pas propre"; git status --short | head -5; exit 1; }
avant=$(wc -l < $W/work/$n/avant.css 2>/dev/null || wc -l < $path)
[ -n "$REPRISE" ] || { avant=$(wc -l < $path); $W/poser.sh $n > $W/work/$n/pose.log 2>&1; code=$?; }
grep -c "paires dont l'ordre compte : 0" $W/work/$n/pose.log | grep -qx 2 || { echo "PREUVE MANQUANTE ($code)"; tail -12 $W/work/$n/pose.log | cut -c1-220; exit 2; }
if grep -q "NOUVEL ÉCART  socle\|NOUVEL ÉCART  élément nu" $W/work/$n/pose.log; then node $W/deplace-ecarts.mjs $path || exit 3; node scripts/check-css-scope.mjs 2>&1 | grep -v "^RÉSOLU" | tail -6 | cut -c1-260 > $W/work/$n/pose-garde.log; else : > $W/work/$n/pose-garde.log; grep "NOUVEL ÉCART\|HORS FAMILLE" $W/work/$n/pose.log > $W/work/$n/pose-garde.log; fi
if grep -q "NOUVEL ÉCART\|HORS FAMILLE" $W/work/$n/pose-garde.log; then echo "GARDE :"; grep "NOUVEL ÉCART\|HORS FAMILLE" $W/work/$n/pose-garde.log | cut -c1-260 | head -12; exit 3; fi
node scripts/check-css-scope.mjs --update > /dev/null 2>&1; node scripts/check-css-scope.mjs > $W/work/$n/garde.log 2>&1 || { echo "GARDE après mise à jour :"; tail -5 $W/work/$n/garde.log | cut -c1-240; exit 4; }
files=$(git status --short -uall | grep -v "css-ecarts.json" | awk '{print $2}')
nb=$(echo "$files" | grep -c "\.css$"); nb=$((nb - 1)); max=$(for x in $files; do [ -f $x ] && wc -l < $x; done | sort -n | tail -1)
regles=$(grep "^règles" $W/work/$n/pose.log | tail -1 | sed 's/ ; contenu.*//')
npx prettier --check $files scripts/css-ecarts.json > /dev/null 2>&1 || { echo "mise en forme à revoir"; exit 5; }
git add -A $files scripts/css-ecarts.json
git commit -q -m "Rangement CSS : $(basename $path) découpée en $nb feuilles

$title. Déplacement seul : $(basename $path) ($avant lignes) devient un sommaire de $nb imports,
une feuille par famille de classes, la plus longue de $max lignes.
Preuves : $regles, contenu identique ; aucune paire de règles
dont l'ordre compte n'est inversée (relevés du code, des 195 écrans et des e2e).
Garde : aucun nouvel écart.

Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_016yn81WTAUNdo8cq4kjRUmk" && echo "$n : $(git log --oneline -1 | cut -c1-9), $nb feuilles, max $max lignes"
