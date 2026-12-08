#!/bin/bash
# Cartes des trois feuilles entremêlées (à relancer quand le relevé change)
W=/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad/css; cd $W; S=/home/user/FlowDSIML/apps/web/src
COMMUNES=$W/common.json PREF=pref/app.json DETAIL=1 NEAR=1 node scc-carte.mjs $S/app.css 2 '*' "1:x.css" 2>&1 >cartes/app.json | cut -c1-170
COMMUNES=$W/common.json PREF=pref/ajouts.json DETAIL=1 NEAR=1 node scc-carte.mjs $S/styles/maquette-ajouts.css 2 '*' "1:x.css" 2>&1 >cartes/ajouts.json | cut -c1-170
COMMUNES=$W/common.json PREF=pref/inspector.json DETAIL=1 NEAR=1 node scc-carte.mjs $S/components/inspector/inspector.css 2 '*' "1:x.css" 2>&1 >cartes/inspector.json | cut -c1-170
