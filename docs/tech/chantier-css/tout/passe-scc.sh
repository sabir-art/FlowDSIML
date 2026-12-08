#!/bin/bash
# passe-scc.sh <nom> : annule la pose en cours, refait la carte avec l'outil des familles croisées (carte actuelle = souhait), repose et enregistre
W=/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad/css; R=/home/user/FlowDSIML; cd $W
IFS='|' read -r n path title pre sub near < <(grep "^$1|" sheets.txt); d=$(dirname $path)
(cd $R && git checkout -- $path scripts/css-ecarts.json && git clean -fdq $d && [ -z "$(git status --short)" ]) || { echo "arbre pas propre"; exit 1; }
[ -f pref/$n.json ] || cp cartes/$n.json pref/$n.json
rm -f work/$n/avant.css
COMMUNES=$W/common.json PREF=pref/$n.json DETAIL=1 NEAR=1 node scc-carte.mjs $R/$path 2 '*' "1:x.css" 2>&1 >cartes/$n.json | cut -c1-170
[ -n "$near" ] || sed -i "s#^$n|\(.*\)|\$#$n|\1|1#" sheets.txt
cd $R && $W/commit-feuille.sh $n 2>/dev/null
