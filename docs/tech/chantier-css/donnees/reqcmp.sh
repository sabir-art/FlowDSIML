#!/bin/bash
# reqcmp.sh <motif egrep des chemins de la zone> <e2e…> : compare les requêtes de la zone, bruit retiré (identifiants, dates)
S=${S:-/tmp/rangement}; pat=$1; shift
norm(){ grep -aE "$pat" "$1" | sed -E 's/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/UUID/g; s/[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}(%3A|:)[0-9]{2}(%3A|:)[0-9.]+Z?/DATE/g; s/"[0-9a-f]{24}"/"HEX"/g' | sort; }
for t in "$@"; do norm $S/req-avant-$t.txt > $S/a.txt; norm $S/req-apres-$t.txt > $S/b.txt; echo "$t: $(wc -l < $S/a.txt) requêtes de la zone avant, $(wc -l < $S/b.txt) après, $(diff $S/a.txt $S/b.txt | grep -c '^[<>]') différence(s)"; diff $S/a.txt $S/b.txt | grep '^[<>]' | head -6 | cut -c1-220; done
