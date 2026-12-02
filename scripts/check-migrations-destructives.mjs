#!/usr/bin/env node
/**
 * Garde des migrations destructrices (audit 6.5, règle « Base de données » de CLAUDE.md) : une instruction qui
 * efface des données ou une structure demande l'accord du propriétaire. Ce script lit chaque migration et relève :
 *   drop table, drop schema, drop column, truncate, delete from sans « where ».
 * Une instruction relevée passe dans deux cas seulement :
 *   - elle porte la mention « -- destructif : accepté » sur sa ligne ou sur la ligne juste au-dessus, suivie de
 *     la raison (qui a donné l'accord, pourquoi) ;
 *   - elle figure dans scripts/migrations-destructives.json, la liste des instructions déjà en place quand le
 *     garde a été écrit (une migration existante ne se modifie jamais : on ne peut pas y ajouter la mention).
 * Les tables temporaires (pg_temp, « create temp table » du même fichier) ne comptent pas.
 * Les corps de fonctions sont lus aussi : un « delete from » sans condition y est tout aussi dangereux.
 * Usage : node scripts/check-migrations-destructives.mjs          (échoue sur une instruction nouvelle)
 *         node scripts/check-migrations-destructives.mjs --init   (réécrit la liste : accord du propriétaire requis)
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = fileURLToPath(new URL('../supabase/migrations/', import.meta.url));
const LIST = fileURLToPath(new URL('./migrations-destructives.json', import.meta.url));
const MARK = /--\s*destructif\s*:\s*accepté/i;

/** Remplace commentaires et chaînes par des espaces, en gardant les retours à la ligne (numéros de ligne intacts). */
export function blank(sql) {
  let out = '';
  let i = 0;
  const pad = (s) => s.replace(/[^\n]/g, ' ');
  while (i < sql.length) {
    if (sql.startsWith('--', i)) {
      const end = sql.indexOf('\n', i);
      const stop = end < 0 ? sql.length : end;
      out += pad(sql.slice(i, stop));
      i = stop;
    } else if (sql.startsWith('/*', i)) {
      const end = sql.indexOf('*/', i + 2);
      const stop = end < 0 ? sql.length : end + 2;
      out += pad(sql.slice(i, stop));
      i = stop;
    } else if (sql[i] === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "'" && sql[j + 1] === "'") j += 2;
        else if (sql[j] === "'") break;
        else j++;
      }
      out += pad(sql.slice(i, j + 1));
      i = j + 1;
    } else {
      out += sql[i];
      i++;
    }
  }
  return out;
}

const NAME = String.raw`((?:"[^"]+"|[\w$]+)(?:\.(?:"[^"]+"|[\w$]+))?)`;
const RULES = [
  { kind: 'drop table', re: new RegExp(String.raw`\bdrop\s+table\s+(?:if\s+exists\s+)?${NAME}`, 'gi') },
  { kind: 'drop schema', re: new RegExp(String.raw`\bdrop\s+schema\s+(?:if\s+exists\s+)?${NAME}`, 'gi') },
  { kind: 'drop column', re: new RegExp(String.raw`\bdrop\s+column\s+(?:if\s+exists\s+)?${NAME}`, 'gi') },
  { kind: 'truncate', re: new RegExp(String.raw`\btruncate\s+(?:table\s+)?(?:only\s+)?${NAME}`, 'gi') },
  {
    kind: 'delete sans where',
    re: new RegExp(String.raw`\bdelete\s+from\s+(?:only\s+)?${NAME}([^;]*)`, 'gi'),
  },
];
const bare = (name) => name.replace(/"/g, '').toLowerCase();

/** Instructions destructrices d'un fichier SQL : [{ kind, target, line, accepted }]. */
export function destructive(sql) {
  const clean = blank(sql);
  const lines = sql.split('\n');
  const temp = new Set(
    [
      ...clean.matchAll(
        new RegExp(
          String.raw`\bcreate\s+(?:temp|temporary)\s+table\s+(?:if\s+not\s+exists\s+)?${NAME}`,
          'gi',
        ),
      ),
    ].map((m) => bare(m[1])),
  );
  const out = [];
  for (const { kind, re } of RULES) {
    for (const m of clean.matchAll(re)) {
      const target = bare(m[1]);
      if (kind !== 'drop column' && (target.startsWith('pg_temp.') || temp.has(target))) continue;
      if (kind === 'delete sans where' && /\b(where|using)\b/i.test(m[2])) continue;
      // « before truncate on t » (déclencheur) et « revoke truncate on t » (droits) ne vident rien
      if (kind === 'truncate' && (target === 'on' || target === 'or')) continue;
      const line = clean.slice(0, m.index).split('\n').length;
      const accepted = MARK.test(lines[line - 1] ?? '') || MARK.test(lines[line - 2] ?? '');
      out.push({ kind, target, line, accepted });
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

/** Clé stable d'une instruction dans la liste : fichier, nature, cible (pas le numéro de ligne). */
export const keyOf = (file, d) => `${file} · ${d.kind} · ${d.target}`;

/** Instructions ni acceptées ni connues : { nouvelles: [...], connues: Map clé → nombre }. */
export function audit(files, known) {
  const left = new Map(Object.entries(known));
  const nouvelles = [];
  for (const { file, sql } of files) {
    for (const d of destructive(sql)) {
      if (d.accepted) continue;
      const key = keyOf(file, d);
      const n = left.get(key) ?? 0;
      if (n > 0) left.set(key, n - 1);
      else nouvelles.push({ file, ...d });
    }
  }
  return nouvelles;
}

function main() {
  const files = readdirSync(DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((file) => ({ file, sql: readFileSync(DIR + file, 'utf8') }));
  if (process.argv.includes('--init')) {
    const counts = {};
    for (const { file, sql } of files)
      for (const d of destructive(sql))
        if (!d.accepted) counts[keyOf(file, d)] = (counts[keyOf(file, d)] ?? 0) + 1;
    writeFileSync(LIST, JSON.stringify(counts, null, 2) + '\n');
    console.log(`Liste réécrite : ${Object.keys(counts).length} instruction(s) déjà en place.`);
    return;
  }
  const known = JSON.parse(readFileSync(LIST, 'utf8'));
  const nouvelles = audit(files, known);
  if (!nouvelles.length) {
    console.log(
      `Migrations : aucune instruction destructrice nouvelle (${files.length} fichiers, ${Object.keys(known).length} instruction(s) d'origine connues).`,
    );
    return;
  }
  for (const d of nouvelles)
    console.error(`supabase/migrations/${d.file}:${d.line} : « ${d.kind} » sur ${d.target}`);
  console.error(
    `\n${nouvelles.length} instruction(s) destructrice(s) sans accord. Une telle instruction demande l'accord du` +
      ` propriétaire (CLAUDE.md, « Base de données »). Une fois l'accord donné, écrire sur la ligne juste au-dessus :\n` +
      `  -- destructif : accepté (qui a donné l'accord, pourquoi)`,
  );
  process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
