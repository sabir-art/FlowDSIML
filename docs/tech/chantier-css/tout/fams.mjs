// fams.mjs feuille [profondeur] : lignes par famille (classe cible, sinon première classe), tous préfixes confondus
import { readFileSync } from 'node:fs';
import { items, classesOf, splitTop, blank } from './css.mjs';
const css = readFileSync(process.argv[2], 'utf8'); const depth = +(process.argv[3] ?? 1); const only = process.argv[4];
const seg = (c) => c.split(/[-_]+/).slice(0, depth).join('-');
const fam = (prelude) => { if (prelude.startsWith('@keyframes')) return '@kf ' + seg(prelude.split(/\s+/)[1]); const first = splitTop(blank(prelude), ',')[0]; let o = '', d = 0; for (const ch of first) { if (ch === '(' || ch === '[') d++; if (d === 0) o += ch; if (ch === ')' || ch === ']') d--; }
  const t = classesOf(o.trim().split(/\s*[>+~]\s*|\s+/).pop())[0]; const cs = classesOf(first).filter((c) => c !== 'mk'); const f = cs[0]; return (t && t !== 'mk' ? seg(t) : '~' ) + (f && (!t || seg(f) !== seg(t)) ? ' ‹' + seg(f) : ''); };
const n = {}; const add = (k, raw) => { (n[k] ??= { l: 0, r: 0 }); n[k].l += raw.split('\n').length; n[k].r++; };
for (const it of items(css)) { if (it.kind === 'group') for (const x of items(css, it.bodyStart, it.bodyEnd)) add(fam(x.prelude), x.raw); else add(fam(it.prelude), it.raw); }
console.log(Object.entries(n).filter(([k]) => !only || k.startsWith(only)).sort((a, b) => b[1].l - a[1].l).map(([k, v]) => `${k}:${v.l}`).join('  '));
