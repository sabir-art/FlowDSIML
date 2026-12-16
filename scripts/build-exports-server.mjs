// L27 (b) : copie groupée des parties d'export réutilisées par la fonction Edge `exports` (HTML accessible, paquet
// SCORM). Les fonctions Edge (Deno) n'importent pas les paquets du dépôt : Vite (mode bibliothèque) regroupe
// packages/exports/src/server.ts et ses dépendances (@flowdsiml/core, @flowdsiml/manifest) en un seul module ES.
// `node scripts/build-exports-server.mjs` régénère supabase/functions/_shared/exports/exports.gen.js ;
// `node scripts/build-exports-server.mjs --check` échoue si la copie n'est plus identique à sa source (lint, CI).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = join(root, 'packages/exports/src/server.ts');
export const OUT = 'supabase/functions/_shared/exports/exports.gen.js';
const HEADER =
  '// FICHIER GÉNÉRÉ par scripts/build-exports-server.mjs depuis packages/exports/src/server.ts : ne pas éditer à la main.\n' +
  '// Régénérer : node scripts/build-exports-server.mjs (le lint échoue si la copie diffère de sa source).\n' +
  '// deno-lint-ignore-file\n';

async function bundle() {
  // Vite est une dépendance de l'app : on le charge depuis apps/web
  const req = createRequire(join(root, 'apps/web/package.json'));
  const { build } = await import(req.resolve('vite'));
  const out = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      target: 'es2022',
      lib: { entry: ENTRY, formats: ['es'], fileName: 'exports' },
    },
  });
  const code = (Array.isArray(out) ? out[0] : out).output[0].code;
  return HEADER + code;
}

const want = await bundle();
const path = join(root, OUT);
if (process.argv.includes('--check')) {
  let have = '';
  try {
    have = readFileSync(path, 'utf8');
  } catch {
    // absent : écart
  }
  if (have !== want) {
    console.error(`${OUT} n'est plus à jour : node scripts/build-exports-server.mjs`);
    process.exit(1);
  }
  console.log(`Copie des exports pour la fonction Edge : à jour (${OUT}).`);
} else {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, want);
  console.log(`Écrit : ${OUT}`);
}
