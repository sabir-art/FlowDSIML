#!/usr/bin/env node
/**
 * Garde de dérive des types de la base (dette du 2 décembre 2026) : packages/supabase-types/src/database.ts est un
 * fichier généré, qui n'était plus régénéré depuis plusieurs lots (33 tables et 116 fonctions manquaient). Ce
 * script compare ses noms à ceux de la base obtenue en rejouant toutes les migrations : tables et colonnes, vues
 * et colonnes, fonctions. Depuis le 15/12 (dette du 10/12, database.ts en partie écrit à la main), il compare aussi
 * le type de chaque colonne de Row (type TypeScript attendu et « | null ») et les arguments des fonctions (noms,
 * « ? » des arguments à valeur par défaut, types). Les fonctions surchargées ne comparent que leurs noms.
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
      const m = /^["']?([\w$-]+)["']?(\?)?\s*:/.exec(src.slice(i));
      if (m) {
        const colon = i + m[0].length;
        const brace = /^\s*\{/.test(src.slice(colon)) ? colon + src.slice(colon).indexOf('{') : -1;
        out.push({ name: m[1], open: brace, optional: !!m[2], colon });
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

/** Texte de la valeur d'une clé (après « : »), jusqu'au « ; » ou à la « , » de même niveau. */
function valueAt(src, from) {
  let depth = 0;
  for (let i = from; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{' || ch === '[' || ch === '(' || ch === '<') depth++;
    else if (ch === '}' || ch === ']' || ch === ')' || (ch === '>' && src[i - 1] !== '=')) {
      if (depth === 0) return src.slice(from, i).trim();
      depth--;
    } else if (depth === 0 && (ch === ';' || ch === ',')) return src.slice(from, i).trim();
  }
  return src.slice(from).trim();
}
/** Entrées « nom?: valeur » de premier niveau d'un bloc « { … } » qui commence à `open`. */
function fieldsOf(src, open) {
  return keysOf(src, open).map((k) => ({ name: k.name, optional: k.optional, value: valueAt(src, k.colon) }));
}
/** Types déclarés dans database.ts : colonnes de Row et arguments des fonctions. */
export function typesDetail(src) {
  const database = /export type Database\s*=\s*\{/.exec(src);
  const pub = block(src, database.index + database[0].length - 1, 'public');
  const section = (key) => {
    const s = block(src, pub.open, key);
    return s && s.open >= 0 ? keysOf(src, s.open) : [];
  };
  const rows = {};
  const inserts = {};
  for (const key of ['Tables', 'Views'])
    for (const t of section(key)) {
      const row = t.open >= 0 ? block(src, t.open, 'Row') : null;
      if (row && row.open >= 0)
        rows[t.name] = Object.fromEntries(fieldsOf(src, row.open).map((f) => [f.name, f.value]));
      const ins = t.open >= 0 ? block(src, t.open, 'Insert') : null;
      if (ins && ins.open >= 0)
        inserts[t.name] = Object.fromEntries(fieldsOf(src, ins.open).map((f) => [f.name, f]));
    }
  const args = {};
  for (const f of section('Functions')) {
    // Surcharge : « | { Args… } | { Args… } » (pas d'accolade juste après « : »)
    if (f.open < 0) {
      args[f.name] = 'overloaded';
      continue;
    }
    const a = block(src, f.open, 'Args');
    if (!a || a.open < 0)
      args[f.name] = []; // Args: never, Record<PropertyKey, never>
    else
      args[f.name] = fieldsOf(src, a.open).map((x) => ({
        name: x.name,
        optional: x.optional,
        value: x.value,
      }));
  }
  return { rows, inserts, args };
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

// ===== Types des colonnes et des arguments (depuis le 15/12) =====
/** Détail de la base : colonnes (type, notnull, énumération), arguments d'entrée et surcharges des fonctions. */
export function schemaDetail(tsv) {
  const columns = {};
  const args = {};
  const overloads = {};
  for (const line of tsv.split('\n')) {
    const [kind, name, field, type, flag, enumName, def] = line.split('\t');
    if (kind === 'table' || kind === 'view')
      (columns[name] ??= {})[field] = {
        type,
        notnull: flag === 'notnull',
        enumName: enumName || '',
        hasDefault: def === 'defaut' || def === 'jamais',
        // identité « generated always » ou colonne calculée : Insert l'écrit « never »
        neverWritten: def === 'jamais',
        view: kind === 'view',
      };
    else if (kind === 'arg')
      (args[name] ??= []).push({ name: field, type, optional: flag === 'defaut', enumName: enumName || '' });
    else if (kind === 'overloads') overloads[name] = Number(field);
  }
  return { columns, args, overloads };
}

const STRING = new Set([
  'uuid',
  'text',
  'date',
  'timestamp with time zone',
  'timestamp without time zone',
  'citext',
  'inet',
]);
const NUMBER = new Set(['integer', 'bigint', 'smallint', 'real', 'double precision', 'numeric']);
/** Type TypeScript qu'écrit supabase gen types pour un type Postgres ; null si le garde ne sait pas le dire. */
export function tsType(pg, enumName = '') {
  if (enumName) return `Database['public']['Enums']['${enumName}']`;
  if (pg.endsWith('[]')) {
    const base = tsType(pg.slice(0, -2));
    return base && `${base}[]`;
  }
  if (STRING.has(pg) || /^character varying/.test(pg)) return 'string';
  if (NUMBER.has(pg)) return 'number';
  if (pg === 'boolean') return 'boolean';
  if (pg === 'json' || pg === 'jsonb') return 'Json';
  return null;
}
const norm = (t) => t.replace(/\s+/g, '').replace(/"/g, "'");
/** Formes admises pour une colonne : « T » ou « T | null » ; un jsonb non nul s'écrit aussi NonNullable<Json>. */
function columnForms(c) {
  const base = tsType(c.type, c.enumName);
  if (!base) return null;
  if (!c.notnull) return [`${base} | null`];
  return base === 'Json' ? ['Json', 'NonNullable<Json>'] : [base];
}

/** Écarts de types entre la base et database.ts, en phrases (tables et fonctions présentes des deux côtés). */
export function compareTypes(db, types) {
  const out = [];
  for (const [table, cols] of Object.entries(db.columns)) {
    const row = types.rows[table];
    if (!row) continue;
    for (const [col, c] of Object.entries(cols)) {
      if (!(col in row)) continue;
      const forms = columnForms(c);
      if (forms && !forms.map(norm).includes(norm(row[col])))
        out.push(
          `table « ${table} » : colonne « ${col} » est « ${row[col]} », attendu « ${forms[0]} » (${c.type}${c.notnull ? ', non nulle' : ''})`,
        );
    }
  }
  // Insert des tables : chaque colonne, facultative (« ? ») si elle est nullable ou a une valeur par défaut
  for (const [table, cols] of Object.entries(db.columns)) {
    const ins = types.inserts?.[table];
    if (!ins || Object.values(cols).some((c) => c.view)) continue;
    for (const [col, c] of Object.entries(cols)) {
      const k = ins[col];
      if (!k) {
        out.push(`table « ${table} » : colonne « ${col} » absente de Insert`);
        continue;
      }
      const optional = !c.notnull || c.hasDefault;
      if (k.optional !== optional)
        out.push(
          `table « ${table} » : Insert « ${col} » ${optional ? 'devrait être facultative (« ? »)' : 'est obligatoire (« ? » en trop)'}`,
        );
      const base = tsType(c.type, c.enumName);
      const forms = c.neverWritten
        ? ['never']
        : base &&
          (c.notnull ? (base === 'Json' ? ['Json', 'NonNullable<Json>'] : [base]) : [`${base} | null`]);
      if (forms && !forms.map(norm).includes(norm(k.value)))
        out.push(`table « ${table} » : Insert « ${col} » est « ${k.value} », attendu « ${forms[0]} »`);
    }
  }
  for (const [fn, list] of Object.entries(db.args)) {
    const known = types.args[fn];
    if (!known || known === 'overloaded' || (db.overloads[fn] ?? 1) > 1) continue;
    const named = list.filter((a) => a.name);
    const byName = Object.fromEntries(known.map((a) => [a.name, a]));
    for (const a of named) {
      const k = byName[a.name];
      if (!k) {
        out.push(`fonction « ${fn} » : argument « ${a.name} » absent de database.ts`);
        continue;
      }
      if (k.optional !== a.optional)
        out.push(
          `fonction « ${fn} » : argument « ${a.name} » ${a.optional ? 'a une valeur par défaut (« ? » attendu)' : 'est obligatoire (« ? » en trop)'}`,
        );
      const want = tsType(a.type, a.enumName);
      if (want && norm(k.value) !== norm(want))
        out.push(
          `fonction « ${fn} » : argument « ${a.name} » est « ${k.value} », attendu « ${want} » (${a.type})`,
        );
    }
    for (const k of known)
      if (!named.some((a) => a.name === k.name))
        out.push(`fonction « ${fn} » : argument « ${k.name} » absent de la base`);
  }
  // Fonction sans argument dans la base, mais avec des arguments dans database.ts
  for (const fn of Object.keys(types.args))
    if (!(fn in db.args) && Array.isArray(types.args[fn]) && types.args[fn].length && db.overloads[fn] === 1)
      out.push(`fonction « ${fn} » : sans argument dans la base, ${types.args[fn].length} dans database.ts`);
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
  const src = readFileSync(TYPES, 'utf8');
  const gaps = [
    ...compare(db, types),
    ...compareTypes(schemaDetail(readFileSync(file, 'utf8')), typesDetail(src)),
  ];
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
      `${new Set(db.functions).size} fonctions comparées à database.ts (noms, types des colonnes, arguments).`,
  );
}
