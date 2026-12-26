// Chaque test e2e de l'app charge le délai de `_delai.cjs` (directement ou par un module commun) : un test bloqué échoue
// au bout de quelques minutes au lieu d'occuper sa part de CI jusqu'au plafond du job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const dir = join(new URL('..', import.meta.url).pathname, 'apps/web/e2e');

function atteint(file, vus = new Set()) {
  if (file.endsWith('_delai.cjs')) return true;
  if (vus.has(file) || !existsSync(file)) return false;
  vus.add(file);
  const src = readFileSync(file, 'utf8');
  return [...src.matchAll(/^(?:const .*= )?require\('(\.[^']+)'\)/gm)].some(([, chemin]) =>
    atteint(resolve(dirname(file), chemin), vus),
  );
}

test('tout e2e a un délai (require de _delai.cjs)', () => {
  const sans = readdirSync(dir)
    .filter((f) => f.endsWith('.e2e.cjs') && !atteint(join(dir, f)))
    .sort();
  assert.deepEqual(sans, [], `ajouter « require('./_delai.cjs'); » : ${sans.join(', ')}`);
});
