import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FACTORY, offenders, sources } from './check-edge-clients.mjs';

test('fonctions réelles : aucun createClient hors de la fabrique', () => {
  assert.deepEqual(offenders(sources()), []);
});

test('un createClient direct dans une fonction est refusé ; la fabrique est permise', () => {
  const direct = "import { createClient } from 'npm:@supabase/supabase-js@2';\nconst a = createClient(u, k);";
  assert.deepEqual(
    offenders([
      [FACTORY, direct],
      ['supabase/functions/track/index.ts', direct],
      ['supabase/functions/media/index.ts', "import { serverClient } from '../_shared/serverClient.ts';"],
    ]),
    ['supabase/functions/track/index.ts'],
  );
});
