// autocarte.mjs feuille profondeur préfixes "1:a.css,294:b.css" : carte des familles d'après les sections actuelles
// Chaque famille (préfixe à N segments, parmi les préfixes de la zone) va dans la section où elle a le plus de lignes.
import { readFileSync } from 'node:fs';
import { items, classesOf, splitTop, blank } from './css.mjs';
const COMMON = process.env.COMMUNES ? new Set(JSON.parse(readFileSync(process.env.COMMUNES, 'utf8'))) : null;
const [, , F, D, P, C] = process.argv; const css = readFileSync(F, 'utf8'); const depth = +D; const zone = P.split(',');
const DEFS = (await import('./fam.mjs')).defsOf(css);
const cuts = C.split(',').map((x) => { const [l, f] = x.split(':'); return [+l, f]; });
const fileAt = (line) => cuts.filter(([l]) => l <= line).at(-1)[1];
const seg = (c) => { let n = 0, i = 0; while (i < c.length) { if (/[-_]/.test(c[i]) && i > 0) { n++; if (n === depth) return c.slice(0, i); while (/[-_]/.test(c[i + 1] ?? '')) i++; } i++; } return c; };
const inZone = (c) => zone[0] === '*' ? c !== 'mk' : zone.includes(c.split(/[-_]/)[0]);
const keys = (prelude) => prelude.startsWith('@keyframes') ? [key1(prelude)] : splitTop(blank(prelude), ',').map((x) => key1(x));
const key1 = (prelude) => { if (prelude.startsWith('@keyframes')) { const n = prelude.split(/\s+/)[1]; return inZone(n) ? seg(n) : null; }
  const first = prelude; let o = '', d = 0; for (const ch of first) { if (ch === '(' || ch === '[') d++; if (d === 0) o += ch; if (ch === ')' || ch === ']') d--; }
  const t = classesOf(o.trim().split(/\s*[>+~]\s*|\s+/).pop())[0];
  if (COMMON && t && (COMMON.has(t) || t.startsWith('fd-'))) { const f0 = classesOf(o).filter((c) => c !== 'mk')[0]; if (f0 && f0 !== t && !f0.startsWith('fd-') && !COMMON.has(f0) && DEFS.has(f0)) return inZone(f0) ? seg(f0) : null; }
  if (t === 'mk' && zone[0] === '*') return 'mk';
  if (t && inZone(t)) return seg(t);
  const cs = classesOf(first).filter((c) => c !== 'mk'); const f = process.env.NEAR ? [...cs].reverse().find(inZone) : cs[0]; return f && inZone(f) ? seg(f) : null; };
const votes = {}; const lineOf = (p) => css.slice(0, p).split('\n').length;
const par = {}; const find = (k) => (par[k] === undefined || par[k] === k ? k : (par[k] = find(par[k])));
const add = (x) => { const ks = keys(x.prelude).filter(Boolean); for (const o of ks) { par[o] ??= o; par[find(o)] = find(ks[0]); } const k = ks[0]; if (!k) return; const f = fileAt(lineOf(x.start + (x.raw.length - x.raw.trimStart().length))); ((votes[k] ??= {})[f] ??= 0); votes[k][f] += x.raw.trim().split('\n').length; };
for (const it of items(css)) { if (it.kind === 'group') for (const x of items(css, it.bodyStart, it.bodyEnd)) add(x); else add(it); }
if (process.env.FAMS) { const groups = {}; for (const k of Object.keys(par)) (groups[find(k)] ??= []).push(k); const { writeFileSync } = await import('node:fs');
  const comp0 = {}; for (const k of Object.keys(par)) { const r = find(k); comp0[r] ??= {}; for (const [f, n] of Object.entries(votes[k] ?? {})) comp0[r][f] = (comp0[r][f] ?? 0) + n; }
  writeFileSync(process.env.FAMS, JSON.stringify({ groups, votes: comp0, sections: cuts.map(([, f]) => f) })); process.exit(0); }
const carte = Object.fromEntries(cuts.map(([, f]) => [f, []])); const size = {};
const comp = {}; for (const k of Object.keys(par)) { votes[k] ??= {}; const r = find(k); comp[r] ??= {}; for (const [f, n] of Object.entries(votes[k])) comp[r][f] = (comp[r][f] ?? 0) + n; }
for (const [k, v] of Object.entries(votes)) { const f = Object.entries(comp[find(k)]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? cuts[0][1]; carte[f].push(k); size[f] = (size[f] ?? 0) + Object.values(v).reduce((a, b) => a + b, 0); }
// une clé courte déjà couverte par une clé plus courte de la même feuille est inutile
for (const f of Object.keys(carte)) carte[f] = carte[f].filter((k) => !carte[f].some((s) => s !== k && k.startsWith(s + '-') && !Object.entries(carte).some(([g, ks]) => g !== f && ks.some((o) => o.length > s.length && k.startsWith(o.slice(0, k.length))))));
// clés forcées à la main (FORCE="clé:feuille,…"), puis un préfixe entier dans une seule feuille devient une seule clé
for (const x of (process.env.FORCE ?? '').split(',').filter(Boolean)) { const [k, f] = x.split(':'); for (const g of Object.keys(carte)) carte[g] = carte[g].filter((o) => o !== k); carte[f].unshift(k); }
const p1 = (k) => k.split(/[-_]/)[0]; const where = {}; for (const [f, ks] of Object.entries(carte)) for (const k of ks) (where[p1(k)] ??= new Set()).add(f);
for (const f of Object.keys(carte)) carte[f] = [...new Set(carte[f].map((k) => (where[p1(k)].size === 1 ? p1(k) : k)))];
carte[process.env.REST ?? cuts[0][1]].push('*');
console.error(Object.entries(size).map(([f, n]) => `${f}≈${n}`).join('  '));
console.log(JSON.stringify(carte));
