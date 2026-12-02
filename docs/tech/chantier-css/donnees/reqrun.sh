#!/bin/bash
# reqrun.sh <étiquette> <e2e…> : lance les e2e en notant les requêtes ; sortie triée dans $S/req-<étiquette>-<e2e>.txt
S=${S:-/tmp/rangement}; tag=$1; shift
cd ${REPO:-$PWD}/apps/web
for t in "$@"; do rm -f $S/req.raw; REQ_LOG=$S/req.raw timeout 500 node -r $S/reqlog.cjs e2e/$t.e2e.cjs > $S/w-$t.log 2>&1; echo "$tag $t: exit $? ok=$(grep -c '^ok' $S/w-$t.log) requêtes=$(wc -l < $S/req.raw) $(grep '^NOT OK' $S/w-$t.log | head -2 | cut -c1-90)"; sort $S/req.raw > $S/req-$tag-$t.txt; done
