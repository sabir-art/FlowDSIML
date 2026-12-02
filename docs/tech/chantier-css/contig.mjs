// Vérifie que chaque préfixe de la carte forme un seul bloc, et chaque fichier un seul bloc.
import { readFileSync } from 'node:fs';
import { items, classesOf, splitTop, blank } from './css.mjs';
const css = readFileSync(process.argv[2], 'utf8'); const files = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const rest = Object.entries(files).find(([, ps]) => ps.includes('*'))?.[0];
const fileOf = new Proxy({}, { get: (t, k) => t[k] ?? rest, has: (t, k) => k in t || !!rest }); for (const [f, ps] of Object.entries(files)) for (const p of ps) if (p !== '*') fileOf[p] = f;
const pref = (c) => c.split(/[-_]/)[0];
const family = (prelude) => { if (prelude.startsWith('@keyframes')) return pref(prelude.split(/\s+/)[1]); const cs = classesOf(splitTop(blank(prelude), ',')[0]).filter((c) => c !== 'mk'); return cs.length ? pref(cs[0]) : '(aucune)'; };
const seq = [];
for (const it of items(css)) { if (it.kind === 'group') { const fs = new Set(items(css, it.bodyStart, it.bodyEnd).map((x) => family(x.prelude))); if (fs.size > 1 && [...fs].some((f) => fileOf[f])) console.log('BLOC MÉLANGÉ', it.prelude, [...fs].join(',')); seq.push([...fs][0]); } else if (it.prelude) seq.push(family(it.prelude)); }
const runs = (key) => { const r = {}; let prev; for (const f of seq) { const k = key(f); if (k !== prev && k) r[k] = (r[k] || 0) + 1; prev = k; } return r; };
const rp = runs((f) => (fileOf[f] ? f : null)), rf = runs((f) => fileOf[f] ?? null);
console.log('préfixes :', Object.entries(rp).map(([k, n]) => `${k}=${n}`).join(' '), '| fichiers :', Object.entries(rf).map(([k, n]) => `${k}=${n}`).join(' '));
if ([...Object.values(rp), ...Object.values(rf)].some((n) => n !== 1)) { console.log('NON CONTIGU'); process.exit(1); }
