#!/usr/bin/env node
/**
 * Garde du faux Supabase des tests e2e (audit 6.3). apps/web/e2e/fake-supabase.cjs imite la base, écrit à la
 * main : un test peut rester vert alors que la vraie fonction ou la vraie table a été renommée ou supprimée.
 * Ce script échoue si le faux sert un nom que la vraie base n'a pas :
 *   - chaque fonction RPC servie (« case 'nom' », « fn === 'nom' » dans le bloc /rest/v1/rpc/) ;
 *   - chaque table citée par le faux ou par un script e2e (« state.tables.nom », « t.nom » dans le faux) ;
 *   - chaque fonction Edge servie (« /functions/v1/nom ») : un dossier supabase/functions/nom doit exister.
 * La référence est packages/supabase-types/src/database.ts, lui-même gardé contre les migrations
 * (scripts/check-db-types.mjs). Le garde vérifie les noms, pas les arguments ni les colonnes.
 * Usage : node scripts/check-faux-supabase.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const E2E = 'apps/web/e2e/';
const FAKE = `${E2E}fake-supabase.cjs`;
const TYPES = 'packages/supabase-types/src/database.ts';

/** Noms déclarés dans une rubrique du schéma « public » de database.ts (Tables, Views, Functions). */
export function declared(types, rubric) {
  const out = new Set();
  let inPublic = false;
  let current = null;
  for (const line of types.split('\n')) {
    if (/^  public: \{/.test(line)) inPublic = true;
    else if (/^  \w+: \{/.test(line)) inPublic = false;
    if (!inPublic) continue;
    const head = /^    (\w+): /.exec(line);
    if (head) current = head[1];
    else if (current === rubric) {
      const name = /^      (\w+):/.exec(line);
      if (name) out.add(name[1]);
    }
  }
  return out;
}

const all = (src, re) => [...src.matchAll(re)].map((m) => m[1]);

/** Fonctions RPC servies par le faux : les noms testés dans le bloc qui traite /rest/v1/rpc/. */
export function servedRpcs(fake) {
  const from = fake.indexOf("p.startsWith('/rest/v1/rpc/')");
  if (from < 0) return null;
  const to = fake.indexOf("p.startsWith('/rest/v1/')", from + 1);
  const block = fake.slice(from, to < 0 ? fake.length : to);
  return new Set([...all(block, /\bcase '([a-z0-9_]+)'/g), ...all(block, /\bfn === '([a-z0-9_]+)'/g)]);
}

/** Tables citées : « state.tables.nom » partout, et « t.nom » dans le faux (où t = state.tables). */
export function citedTables(fake, others = []) {
  const out = new Set(all(fake, /\bstate\.tables\.([a-z0-9_]+)/g));
  if (/\bconst t = state\.tables;/.test(fake)) for (const n of all(fake, /\bt\.([a-z0-9_]+)\b/g)) out.add(n);
  for (const src of others) for (const n of all(src, /\bstate\.tables\.([a-z0-9_]+)/g)) out.add(n);
  return out;
}

/** Fonctions Edge servies par le faux. */
export const servedEdge = (fake) => new Set(all(fake, /'\/functions\/v1\/([a-z0-9-]+)/g));

/** Écarts : [{ kind, name }] pour chaque nom servi que la vraie base n'a pas. */
export function audit({ fake, others = [], types, edgeDirs }) {
  const rpcs = servedRpcs(fake);
  if (!rpcs || !rpcs.size)
    return [{ kind: 'structure', name: 'bloc /rest/v1/rpc/ introuvable ou vide dans le faux' }];
  const functions = declared(types, 'Functions');
  const tables = new Set([...declared(types, 'Tables'), ...declared(types, 'Views')]);
  if (!functions.size || !tables.size) return [{ kind: 'structure', name: `${TYPES} illisible` }];
  const out = [];
  for (const name of [...rpcs].sort()) if (!functions.has(name)) out.push({ kind: 'fonction RPC', name });
  for (const name of [...citedTables(fake, others)].sort())
    if (!tables.has(name)) out.push({ kind: 'table', name });
  for (const name of [...servedEdge(fake)].sort())
    if (!edgeDirs.has(name)) out.push({ kind: 'fonction Edge', name });
  return out;
}

function main() {
  const read = (p) => readFileSync(ROOT + p, 'utf8');
  const fake = read(FAKE);
  const others = readdirSync(ROOT + E2E)
    .filter((f) => f.endsWith('.cjs') && E2E + f !== FAKE)
    .map((f) => read(E2E + f));
  const edgeDirs = new Set(
    readdirSync(ROOT + 'supabase/functions').filter((d) =>
      existsSync(`${ROOT}supabase/functions/${d}/index.ts`),
    ),
  );
  const found = audit({ fake, others, types: read(TYPES), edgeDirs });
  if (!found.length) {
    console.log(
      `Faux Supabase : ${servedRpcs(fake).size} fonctions RPC, ${citedTables(fake, others).size} tables et ` +
        `${servedEdge(fake).size} fonctions Edge servies, toutes connues de la vraie base.`,
    );
    return;
  }
  for (const d of found) console.error(`${FAKE} : ${d.kind} « ${d.name} » absente de la vraie base`);
  console.error(
    `\n${found.length} nom(s) servi(s) par le faux Supabase sans équivalent dans ${TYPES} ou supabase/functions.\n` +
      `La vraie base a changé : mettre le faux et les tests à jour (ne pas retirer le nom du garde).`,
  );
  process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
