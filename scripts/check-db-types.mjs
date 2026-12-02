#!/usr/bin/env node
/**
 * Garde de dérive des types de la base (dette du 2 décembre 2026) : packages/supabase-types/src/database.ts est un
 * fichier généré, qui n'était plus régénéré depuis plusieurs lots (33 tables et 116 fonctions manquaient). Ce
 * script compare ses noms à ceux de la base obtenue en rejouant toutes les migrations : tables et colonnes, vues
 * et colonnes, fonctions. Il ne compare pas les types des colonnes ni les arguments des fonctions.
 * Usage : après supabase/tests/local/run.sh,
 *   psql -d flowdsiml_test -XtA -F $'\t' -f supabase/tests/local/schema_names.sql > schema.tsv
 *   node scripts/check-db-types.mjs schema.tsv
 * En cas d'écart : régénérer database.ts (pnpm db:types:local sur la base locale des migrations).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TYPES = fileURLToPath(new URL('../packages/supabase-types/src/database.ts', import.meta.url));

/** Clés de premier niveau d'un bloc « { … } » qui commence à l'accolade ouvrante `open`. */
function keysOf(src, open) {
  const out = [];
  let depth = 0;
  let i = open;
  let expectKey = false;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{' || ch === '[' || ch === '(' || ch === '<') depth++;
    else if (ch === '}' || ch === ']' || ch === ')' || (ch === '>' && src[i - 1] !== '=')) {
      depth--;
      if (depth === 0) break;
    }
    if (depth === 1 && (ch === '{' || ch === ';' || ch === ',')) expectKey = true;
    else if (depth === 1 && expectKey && /[A-Za-z_"']/.test(ch)) {
      const m = /^["']?([\w$-]+)["']?\??\s*:/.exec(src.slice(i));
      if (m) {
        const colon = i + m[0].length;
        const brace = /^\s*\{/.test(src.slice(colon)) ? colon + src.slice(colon).indexOf('{') : -1;
        out.push({ name: m[1], open: brace });
        i = colon - 1;
      }
      expectKey = false;
    } else if (depth === 1 && !/\s/.test(ch)) expectKey = false;
  }
  return out;
}
const block = (src, from, key) => keysOf(src, from).find((k) => k.name === key);

/** Noms déclarés dans database.ts : { tables: { nom: [colonnes] }, views: { … }, functions: [noms] }. */
export function typesNames(src) {
  const database = /export type Database\s*=\s*\{/.exec(src);
  if (!database) throw new Error('« export type Database » introuvable dans database.ts');
  const pub = block(src, database.index + database[0].length - 1, 'public');
  if (!pub || pub.open < 0) throw new Error('bloc « public » introuvable dans database.ts');
  const section = (key) => {
    const s = block(src, pub.open, key);
    return s && s.open >= 0 ? keysOf(src, s.open) : [];
  };
  const withColumns = (key) =>
    Object.fromEntries(
      section(key).map((t) => {
        const row = t.open >= 0 ? block(src, t.open, 'Row') : null;
        return [t.name, row && row.open >= 0 ? keysOf(src, row.open).map((c) => c.name) : []];
      }),
    );
  return {
    tables: withColumns('Tables'),
    views: withColumns('Views'),
    functions: section('Functions').map((f) => f.name),
  };
}

/** Noms de la base, lus dans la sortie de schema_names.sql (« genre <tab> nom <tab> colonne »). */
export function schemaNames(tsv) {
  const out = { tables: {}, views: {}, functions: [], partitioned: [] };
  for (const line of tsv.split('\n')) {
    const [kind, name, column] = line.split('\t');
    if (kind === 'function') out.functions.push(name);
    else if (kind === 'partitioned') out.partitioned.push(name);
    else if (kind === 'table' || kind === 'view') (out[`${kind}s`][name] ??= []).push(column);
  }
  return out;
}

/** Écarts entre la base et les types, en phrases. */
export function compare(db, types) {
  const out = [];
  // Partitions (« events_2026_12 ») : créées selon la date, donc ni exigées ni refusées dans database.ts
  const isPartition = (name) => (db.partitioned ?? []).some((p) => name.startsWith(`${p}_`));
  for (const [key, label] of [
    ['tables', 'table'],
    ['views', 'vue'],
  ]) {
    for (const name of Object.keys(db[key]))
      if (!(name in types[key])) out.push(`${label} « ${name} » : dans la base, absente de database.ts`);
    for (const name of Object.keys(types[key]))
      if (!(name in db[key]) && !isPartition(name))
        out.push(`${label} « ${name} » : dans database.ts, absente de la base`);
    for (const [name, columns] of Object.entries(db[key])) {
      if (!(name in types[key])) continue;
      const known = new Set(types[key][name]);
      const real = new Set(columns);
      for (const c of real)
        if (!known.has(c)) out.push(`${label} « ${name} » : colonne « ${c} » absente de database.ts`);
      for (const c of known)
        if (!real.has(c)) out.push(`${label} « ${name} » : colonne « ${c} » absente de la base`);
    }
  }
  const real = new Set(db.functions);
  const known = new Set(types.functions);
  for (const f of real)
    if (!known.has(f)) out.push(`fonction « ${f} » : dans la base, absente de database.ts`);
  for (const f of known)
    if (!real.has(f)) out.push(`fonction « ${f} » : dans database.ts, absente de la base`);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  if (!file) {
    console.error(
      'Usage : node scripts/check-db-types.mjs schema.tsv (sortie de supabase/tests/local/schema_names.sql)',
    );
    process.exit(2);
  }
  const db = schemaNames(readFileSync(file, 'utf8'));
  const types = typesNames(readFileSync(TYPES, 'utf8'));
  if (!Object.keys(db.tables).length) {
    console.error('Aucune table lue dans la base : les migrations ont-elles été rejouées ?');
    process.exit(2);
  }
  const gaps = compare(db, types);
  for (const g of gaps) console.error(`ÉCART  ${g}`);
  if (gaps.length) {
    console.error(
      `\n${gaps.length} écart(s) entre la base des migrations et packages/supabase-types/src/database.ts : ` +
        'régénérez les types (pnpm db:types:local) et joignez database.ts au commit.',
    );
    process.exit(1);
  }
  console.log(
    `Types de la base à jour : ${Object.keys(db.tables).length} tables, ${Object.keys(db.views).length} vues, ` +
      `${new Set(db.functions).size} fonctions comparées à database.ts.`,
  );
}
