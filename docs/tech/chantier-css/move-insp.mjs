// E3 lot 2 : les règles d'inspector.css qui définissent une classe de l'éditeur rejoignent la feuille de cette classe (à la fin).
import { readFileSync, writeFileSync } from 'node:fs';
import { items, classesOf, subject, splitTop, blank } from './css.mjs';
const SRC = '/home/user/FlowDSIML/apps/web/src/'; const INSP = SRC + 'components/inspector/inspector.css'; const ED = SRC + 'pages/editor/';
const files = JSON.parse(readFileSync(new URL('./lots3.json', import.meta.url), 'utf8')); const fileOf = {}; for (const [f, ps] of Object.entries(files)) for (const p of ps) if (p !== '*') fileOf[p] = f;
const pref = (c) => c.split(/[-_]/)[0];
const destOf = (prelude) => { const d = new Set(splitTop(blank(prelude), ',').map((s) => s.trim()).filter(Boolean).map((s) => { const t = classesOf(subject(s))[0]; return t && fileOf[pref(t)] ? fileOf[pref(t)] : null; })); if (d.size === 2 && d.has(null)) d.delete(null); // une règle « classe de l'éditeur, puis classe commune » suit la classe de l'éditeur
  return d.size === 1 ? [...d][0] : null; };
const css = readFileSync(INSP, 'utf8'); const top = items(css);
const norm = (x) => x.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').trim();
let KEEP = new Set(); try { KEEP = new Set(JSON.parse(readFileSync(new URL('./keep.json', import.meta.url), 'utf8'))); } catch {}
const kept = (it, ctx = '') => KEEP.has(`${ctx} § ${norm(it.prelude)} § ${norm(it.body)}`);
let keep = ''; const out = {}; let moved = 0, left = 0;
for (const it of top) {
  let dest = null;
  if (it.kind === 'rule') dest = kept(it) ? null : destOf(it.prelude);
  else if (it.kind === 'group') { const inner = items(css, it.bodyStart, it.bodyEnd); const ds = new Set(inner.map((x) => (x.kind === 'rule' && !inner.some((y) => kept(y, it.prelude)) ? destOf(x.prelude) : null))); if (ds.size === 1) dest = [...ds][0]; else if ([...ds].some(Boolean)) { left++; console.log('bloc laissé (mêlé) :', it.prelude); } }
  if (dest) { out[dest] = (out[dest] ?? '') + it.raw; moved++; } else keep += it.raw + (it.trail ?? '');
}
writeFileSync(INSP, keep.replace(/\s*$/, '\n'));
for (const [f, text] of Object.entries(out)) { const cur = readFileSync(ED + f, 'utf8'); writeFileSync(ED + f, cur.replace(/\s*$/, '\n') + '\n/* ===== INSPECTOR-01 : habillage des panneaux (venu de components/inspector/inspector.css) ===== */' + text.replace(/\s*$/, '\n')); }
console.log(moved, 'éléments déplacés vers', Object.keys(out).join(', '), ';', left, 'blocs mêlés laissés');
