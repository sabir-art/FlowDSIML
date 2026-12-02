// E2 : découpe editor.css (déjà regroupé) en un fichier par bloc, et en fait un sommaire d'@import.
import { readFileSync, writeFileSync } from 'node:fs';
import { items, classesOf, splitTop, blank } from './css.mjs';
const DIR = '/home/user/FlowDSIML/apps/web/src/pages/editor/';
const css = readFileSync(process.argv[3] ?? DIR + 'editor.css', 'utf8'); const files = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const rest = Object.entries(files).find(([, ps]) => ps.includes('*'))?.[0];
const fileOf = {}; for (const [f, ps] of Object.entries(files)) for (const p of ps) if (p !== '*') fileOf[p] = f;
const pref = (c) => c.split(/[-_]/)[0];
const family = (prelude) => { if (prelude.startsWith('@keyframes')) return pref(prelude.split(/\s+/)[1]); const first = splitTop(blank(prelude), ',')[0]; const cs = classesOf(first).filter((c) => c !== 'mk'); if (process.env.CIBLE) { let o = '', d = 0; for (const ch of first) { if (ch === '(' || ch === '[') d++; if (d === 0) o += ch; if (ch === ')' || ch === ']') d--; } const t = classesOf(o.trim().split(/\s*[>+~]\s*|\s+/).pop())[0]; if (t && t !== 'mk' && fileOf[pref(t)]) return pref(t); } return cs.length ? pref(cs[0]) : '(aucune)'; };
const order = []; const text = {};
for (const it of items(css)) {
  const fam = it.kind === 'group' ? family(items(css, it.bodyStart, it.bodyEnd)[0].prelude) : family(it.prelude);
  const f = fileOf[fam] ?? rest;
  if (order.at(-1) !== f) { if (order.includes(f)) throw new Error('bloc non contigu : ' + f); order.push(f); text[f] = ''; }
  text[f] += it.raw + (it.trail ?? '');
}
for (const f of order) writeFileSync(DIR + f, text[f].replace(/^\s+/, '').replace(/\s*$/, '\n'));
writeFileSync(DIR + 'editor.css', `/* Styles de l'éditeur : sommaire. Chaque sous-fonction a sa feuille, à côté de son composant.
   L'ordre des imports est l'ordre d'origine des règles : ne pas le changer sans preuve
   (docs/tech/plan-css.md, étape E2). Une règle nouvelle va dans la feuille de sa sous-fonction. */
${order.map((f) => `@import './${f}';`).join('\n')}
`);
console.log(order.map((f) => `${f} ${text[f].split('\n').length}`).join('\n'));
