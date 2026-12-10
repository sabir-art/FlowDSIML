// Garde des clients Supabase des fonctions Edge (dettes.md, 09/12) : toute fonction passe par
// `supabase/functions/_shared/serverClient.ts`, qui fixe les options serveur (ni session, ni minuterie de
// rafraîchissement). Un `createClient` direct ailleurs est refusé. (La clé service_role sert aussi de secret de
// signature dans access-email, open-center et open-demo : ces lectures restent dans leur fonction.)
// `node scripts/check-edge-clients.mjs` : échoue en listant les fichiers fautifs.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FACTORY = 'supabase/functions/_shared/serverClient.ts';

/** Fichiers .ts des fonctions (tests compris : un test ne crée pas de vrai client non plus). */
export function sources(base = root) {
  const out = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith('.ts'))
        out.push([relative(base, p).split('\\').join('/'), readFileSync(p, 'utf8')]);
    }
  };
  walk(join(base, 'supabase/functions'));
  return out;
}

/** Fichiers qui créent un client hors de la fabrique. */
export function offenders(files) {
  return files
    .filter(([file]) => file !== FACTORY)
    .filter(([, src]) => /\bcreateClient\b/.test(src))
    .map(([file]) => file);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const bad = offenders(sources());
  if (bad.length) {
    console.error(
      `Fonctions Edge : passez par serverClient() ou userClient() (${FACTORY}), jamais createClient en direct :\n  ${bad.join('\n  ')}`,
    );
    process.exit(1);
  }
  console.log('Fonctions Edge : tous les clients Supabase passent par la fabrique commune.');
}
