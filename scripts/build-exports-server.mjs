// L27 (b) : copie groupée des parties d'export réutilisées par la fonction Edge `exports` (HTML accessible, paquet
// SCORM). Les fonctions Edge (Deno) n'importent pas les paquets du dépôt : Vite (mode bibliothèque) regroupe
// packages/exports/src/server.ts et ses dépendances (@flowdsiml/core, @flowdsiml/manifest) en un seul module ES.
// `node scripts/build-exports-server.mjs` régénère supabase/functions/_shared/exports/exports.gen.js et
// offline.gen.js (lecteur hors ligne des paquets SCORM, compilé comme pour l'app par apps/web/vite.offline.ts) ;
// `node scripts/build-exports-server.mjs --check` échoue si une copie n'est plus identique à sa source (lint, CI).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = join(root, 'packages/exports/src/server.ts');
export const OUT = 'supabase/functions/_shared/exports/exports.gen.js';
export const OUT_OFFLINE = 'supabase/functions/_shared/exports/offline.gen.js';
const header = (src) =>
  `// FICHIER GÉNÉRÉ par scripts/build-exports-server.mjs depuis ${src} : ne pas éditer à la main.\n` +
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
  return header('packages/exports/src/server.ts') + code;
}

/** Lecteur hors ligne (apps/player/src/offline.tsx), même compilation que le module virtuel de l'app. */
async function bundleOffline() {
  const { bundleOffline: build } = await import(join(root, 'apps/web/vite.offline.ts'));
  const { js, css } = await build();
  return (
    header('apps/player/src/offline.tsx (apps/web/vite.offline.ts)') +
    `export const js = ${JSON.stringify(js)};\nexport const css = ${JSON.stringify(css)};\n`
  );
}

const outputs = [
  [OUT, await bundle()],
  [OUT_OFFLINE, await bundleOffline()],
];
const check = process.argv.includes('--check');
let stale = false;
for (const [out, want] of outputs) {
  const path = join(root, out);
  if (check) {
    let have = '';
    try {
      have = readFileSync(path, 'utf8');
    } catch {
      // absent : écart
    }
    if (have !== want) {
      console.error(`${out} n'est plus à jour : node scripts/build-exports-server.mjs`);
      stale = true;
    } else console.log(`Copie pour la fonction Edge exports : à jour (${out}).`);
  } else {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, want);
    console.log(`Écrit : ${out}`);
  }
}
if (stale) process.exit(1);
