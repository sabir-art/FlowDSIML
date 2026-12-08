#!/bin/bash
# feuille.sh <nom> <chemin de la feuille depuis la racine> "Titre"   (carte : cartes/<nom>.json ; descriptions : cartes/<nom>.desc.json)
# Variables : PREFIX (préfixe des nouvelles feuilles), SUB (sous-dossier), NEAR, DRY.
# Regroupe (E1), prouve, découpe (E2), prouve, pose dans le dépôt, met en forme, relance la preuve et le garde.
W=/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad/css; R=/home/user/FlowDSIML
ORA=1; [ -n "$PRUDENT" ] && ORA=; n=$1; f=$R/$2; d=$(dirname $f); b=$(basename $f); T=$W/work/$n; mkdir -p $T; cd $W
[ -f $T/avant.css ] || cp $f $T/avant.css
CIBLE=1 ORACLE=$ORA node regroup.mjs $T/avant.css $T/e1.css cartes/$n.json > $T/regroup.log 2>&1 || { head -${LINES_ERR:-60} $T/regroup.log | cut -c1-230; exit 2; }
grep -h "mêlés" $T/regroup.log | head -5; tail -1 $T/regroup.log
ORACLE=$ORA node verify.mjs $T/avant.css $T/e1.css | tail -2 || exit 3
DESC=; [ -f cartes/$n.desc.json ] && DESC=cartes/$n.desc.json
node split-gen.mjs cartes/$n.json $T/e1.css $T/out $b "$3" $DESC || exit 4
[ "$DRY" ] && exit 0
new=$(cd $T/out && find . -name '*.css' | sed 's#^\./##')
for x in $new; do [ -e $d/$x ] && [ "$x" != "$b" ] && { echo "EXISTE DÉJÀ : $d/$x"; exit 5; }; done
(cd $T/out && cp -r --parents $new $d/) && (cd $R && npx prettier --write $(for x in $new; do echo $d/$x; done) > /dev/null)
node -e "
const fs=require('fs');const s=fs.readFileSync('$d/$b','utf8');const o=[...s.matchAll(/@import '\.\/([^']+)';/g)].map(m=>m[1]);
fs.writeFileSync('$T/concat.css',o.map(x=>fs.readFileSync('$d/'+x,'utf8')).join('\n'));"
echo "après mise en forme :"; ORACLE=$ORA node verify.mjs $T/avant.css $T/concat.css | tail -2 || exit 6
cd $R && wc -l $(for x in $new; do echo $d/$x; done) | sort -n | tail -3 | tr '\n' ' '; echo
node scripts/check-css-scope.mjs 2>&1 | grep -v "^RÉSOLU" | tail -6 | cut -c1-260
