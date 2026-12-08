// Preuve statique : mêmes règles avant et après, et aucune paire « dont l'ordre compte » inversée.
// Usage : node verify.mjs avant.css après.css
import { readFileSync } from 'node:fs';
import { flatRules, conflict, makeMay } from './css.mjs';
const J = (n) => JSON.parse(readFileSync(new URL(n, import.meta.url), 'utf8'));
const may = process.env.ORACLE ? makeMay(J(process.env.ORACLE_STAT ?? './oracle-static.json'), J('./oracle-dom.json'), J('./reviewed.json')) : () => true;
const norm = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
const load = (f) => flatRules(readFileSync(f, 'utf8')).map((r) => ({ ...r, key: `${r.ctx.join('|')} § ${norm(r.it.prelude)} § ${norm(r.it.body)}` }));
const A = load(process.argv[2]), B = load(process.argv[3]);
const pos = {}; B.forEach((r, i) => (pos[r.key] ??= []).push(i));
const seen = {}; let missing = 0;
const at = A.map((r) => { const n = (seen[r.key] = (seen[r.key] ?? -1) + 1); const p = pos[r.key]?.[n]; if (p === undefined) missing++; return p; });
const ka = A.map((r) => r.key).sort().join('\n'), kb = B.map((r) => r.key).sort().join('\n');
console.log(`règles : ${A.length} avant, ${B.length} après ; contenu identique : ${ka === kb}`);
if (ka !== kb || missing) { console.log('RÈGLES DIFFÉRENTES'); process.exit(1); }
let inv = 0, bad = 0; const pairs = [];
for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) if (at[i] > at[j]) { inv++; const hit = conflict(A[i], A[j], may); if (hit) { bad++; pairs.push([A[i].key, A[j].key]); if (bad <= 20) console.log(`INVERSÉE : « ${hit.s1} » ¦ « ${hit.s2} » (${hit.props.slice(0, 4).join(', ')})`); } }
console.log(`paires de règles inversées : ${inv} ; parmi elles, paires dont l'ordre compte : ${bad}`);
if (process.env.OUT) (await import('node:fs')).writeFileSync(process.env.OUT, JSON.stringify(pairs));
process.exit(bad ? 1 : 0);
