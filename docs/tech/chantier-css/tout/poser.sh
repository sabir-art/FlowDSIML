#!/bin/bash
# poser.sh <nom> : pose la découpe d'une feuille (ligne de sheets.txt), sans commit
W=/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad/css
IFS='|' read -r n path title pre sub near < <(grep "^$1|" $W/sheets.txt)
[ -n "$n" ] || { echo "feuille inconnue : $1"; exit 1; }
PREFIX="$pre" SUB="$sub" NEAR="$near" ORDRE="$near" COMMUNES="${near:+$W/common.json}" DRY="$DRY" $W/feuille.sh "$n" "$path" "$title"
