#!/bin/bash
# styles-run.sh <étiquette> : lance les e2e qui ouvrent le lecteur, 4 à la fois, et relève ses styles calculés
. /tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad/env.sh; W=/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad/css; cd /home/user/FlowDSIML/apps/web
export TAG=$1 W; mkdir -p $W/styles; rm -f $W/styles/$TAG-*.txt $W/styles/$TAG.codes
one() { STYLES_OUT=$W/styles/$TAG-$1.txt timeout 300 node -r $W/styles-e2e.cjs e2e/$1.e2e.cjs > /dev/null 2>&1; echo "$1 $?" >> $W/styles/$TAG.codes; }
export -f one
cat $W/player-e2e.txt | xargs -P 4 -I{} bash -c 'one {}'
cat $W/styles/$TAG-*.txt 2>/dev/null | sort -u > $W/styles/$TAG.all; echo "$TAG : $(wc -l < $W/styles/$TAG.all) états de style, codes : $(awk '{print $2}' $W/styles/$TAG.codes | sort | uniq -c | tr '\n' ' ')"
