#!/bin/bash
# virt.sh sortie : feuille virtuelle dans l'ordre du document (écran Éditeur), sources pour l'éditeur et l'inspecteur
S=/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad; B=$S/base/dist/assets; D=/home/user/FlowDSIML/apps/web/src/pages/editor; out=$1; : > $out
for n in index vars ai ListToolbar MediaLibrary vignettes; do cat $B/$n-*.css >> $out; echo >> $out; done
cat $(grep -o "'\./[^']*'" $D/editor.css | tr -d "'" | sed "s|^\./|$D/|") >> $out
for n in ShareDialog styles present; do cat $B/$n-*.css >> $out; echo >> $out; done
cat /home/user/FlowDSIML/apps/web/src/components/inspector/inspector.css >> $out
python3 - $B/EditorPage-*.css >> $out <<'PY'
import sys
s=open(sys.argv[1]).read(); k='.var-rte__add>.var-rte__add-braces{display:block}'; i=s.rfind(k); assert i>0; print(s[i+len(k):])
PY
