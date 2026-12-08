// Oracle statique, d'après le code de l'app :
//   co    : classes posées sur un même élément (même expression className, ou classe passée à un composant) ;
//   chain : classes qui peuvent se trouver sur une même lignée ancêtre → descendant (fichiers qui se rendent
//           l'un l'autre par leurs imports, ou composant « enveloppe » qui reçoit des enfants).
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { parseSelectors } from '/home/user/FlowDSIML/scripts/check-css-scope.mjs';
const R = '/home/user/FlowDSIML';
const PX = !!process.env.PX; // lecteur et extension : racines en plus, et prudence par fichier
const roots = ['apps/web/src', 'packages/ui/src', 'packages/orb/src', 'packages/player-core/src', 'packages/core/src', ...(process.env.PX === 'player' ? ['apps/player/src'] : PX ? ['apps/player/src', 'apps/extension/entrypoints', 'apps/extension/lib'] : [])];
function* walk(d, re) { for (const n of readdirSync(d)) { if (n === 'node_modules') continue; const p = join(d, n); if (statSync(p).isDirectory()) yield* walk(p, re); else if (re.test(n)) yield p; } }
// 1. classes connues des feuilles
const known = new Set();
for (const root of roots) for (const f of walk(join(R, root), /\.css$/)) for (const { selector } of parseSelectors(readFileSync(f, 'utf8'))) for (const m of selector.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) known.add(m[1]);
const knownList = [...known];
// 2. fichiers
const F = {};
// Gabarit : « cls${c ? ' x' : ''} » pose cls en entier (et x) ; « cls${suffixe} » vaut toutes les classes de ce début.
const tpl = (body) => {
  let out = '', i = 0;
  while (i < body.length) {
    if (body[i] === '$' && body[i + 1] === '{') {
      let d = 1, k = i + 2; while (k < body.length && d > 0) { if (body[k] === '{') d++; else if (body[k] === '}') d--; k++; }
      const inner = body.slice(i + 2, k - 1); const LIT = /'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"/g;
      const lits = [...inner.matchAll(LIT)].map((m) => m[1] ?? m[2]);
      const complete = lits.length > 0 && lits.every((l) => l === '' || l.startsWith(' ')) && /\?\s*:\s*$/.test(inner.replace(LIT, ''));
      out += (complete ? ' ' : '\u0001 ') + lits.join(' ') + ' '; i = k;
    } else out += body[i++];
  }
  return out;
};
const tokens = (expr) => { // classes d'une expression ; « cm-item--${x} » vaut toutes les classes de ce début
  const out = new Set();
  for (const m of expr.matchAll(/'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\])*)`/g)) {
    const s = m[3] !== undefined ? tpl(m[3]) : (m[1] ?? m[2]).replace(/\$\{/g, '\u0001 ');
    for (const t of s.split(/\s+/)) {
      if (t.endsWith('\u0001')) { const p = t.slice(0, -1); if (p.length >= 2) for (const k of knownList) if (k.startsWith(p)) out.add(k); }
      else if (known.has(t)) out.add(t);
      else if (/[-_]$/.test(t) && t.length >= 3) for (const k of knownList) if (k.startsWith(t)) out.add(k);
    }
  }
  return out;
};
for (const root of roots) for (const f of walk(join(R, root), /\.(tsx|ts)$/)) {
  if (/\.test\.|\.d\.ts$/.test(f)) continue;
  const src = readFileSync(f, 'utf8');
  const imports = [];
  for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
    const spec = m[1];
    if (spec.startsWith('.')) { const base = resolve(dirname(f), spec); for (const c of [base, base + '.ts', base + '.tsx', join(base, 'index.ts'), join(base, 'index.tsx')]) if (existsSync(c) && statSync(c).isFile()) { imports.push(c); break; } }
    else if (spec.startsWith('@flowdsiml/')) imports.push('PKG:' + spec.split('/')[1]);
  }
  F[f] = { src, imports, mentions: tokens(src), wrapper: /\bchildren\b|ReactNode|ReactElement|JSX\.Element/.test(src), groups: [] };
  // expressions de classes
  for (const m of src.matchAll(/\b(\w*[cC]lass(?:Name)?)\s*[=:]\s*/g)) {
    let i = m.index + m[0].length; let expr = '';
    if (src[i] === '"' || src[i] === "'") { const e = src.indexOf(src[i], i + 1); expr = src.slice(i, e + 1); }
    else if (src[i] === '{') { let d = 1, k = i + 1; while (k < src.length && d > 0) { if (src[k] === '{') d++; else if (src[k] === '}') d--; k++; } expr = src.slice(i, k); }
    else { const e = src.slice(i).search(/[;\n]/); expr = src.slice(i, i + (e < 0 ? 200 : e)); }
    const toks = tokens(expr); if (!toks.size) continue;
    const bare = expr.replace(/'[^'\n]*'|"[^"\n]*"/g, '');
    const before = src.slice(Math.max(0, m.index - 1500), m.index); const lt = before.lastIndexOf('<');
    const tag = lt >= 0 ? /^<([A-Z][\w.]*)/.exec(before.slice(lt)) : null;
    F[f].groups.push({ toks, passes: /\b(className|cls|rest|props)\b/.test(bare), onComp: tag ? tag[1].split('.')[0] : null });
  }
}
const pkgFiles = (p) => Object.keys(F).filter((f) => f.startsWith(join(R, 'packages', p, 'src')));
for (const f of Object.keys(F)) F[f].imports = [...new Set(F[f].imports.flatMap((x) => (x.startsWith('PKG:') ? pkgFiles(x.slice(4)) : [x])).filter((x) => F[x]))];
// 3. co : même expression ; classe posée sur un composant × classes que ce composant pose avec la prop reçue
const co = new Set(); const addCo = (a, b) => { if (a !== b) co.add(a < b ? `${a} ${b}` : `${b} ${a}`); };
const passBy = {}; // nom de composant → classes
for (const [f, x] of Object.entries(F)) { const comps = [...x.src.matchAll(/(?:function|const)\s+([A-Z]\w*)/g)].map((m) => m[1]); for (const g of x.groups) { const a = [...g.toks]; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) addCo(a[i], a[j]); if (g.passes) for (const c of comps) for (const t of g.toks) (passBy[c] ??= new Set()).add(t); } }
for (const x of Object.values(F)) for (const g of x.groups) if (g.onComp) for (const p of passBy[g.onComp] ?? []) for (const t of g.toks) addCo(p, t);
if (PX && process.env.PX !== 'player') for (const [f, x] of Object.entries(F)) { if (!(process.env.PX === "ext" ? /apps\/extension\// : /apps\/(player|extension)\/|packages\/(player-core|orb)\//).test(f)) continue; const a = [...x.mentions]; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) addCo(a[i], a[j]); }
// Lecteur : une classe citée hors d'une expression de classes (variable, classList, HTML écrit à la main) peut
// se trouver avec n'importe quelle classe du même fichier
if (process.env.PX === 'player') for (const [f, x] of Object.entries(F)) { if (!/apps\/player\/|packages\/(player-core|orb)\//.test(f)) continue; const inExpr = new Set(x.groups.flatMap((g) => [...g.toks])); const loose = [...x.mentions].filter((c) => !inExpr.has(c)); for (const l of loose) for (const c of x.mentions) addCo(l, c); if (loose.length) console.log(f.split('FlowDSIML/')[1], loose.length, 'classe(s) hors expression'); }
const chain = new Set(); const cls = [];
writeFileSync(new URL(PX ? './oracle-static-px.json' : './oracle-static.json', import.meta.url), JSON.stringify({ co: [...co], chain: [...chain], seen: cls }));
console.log(`${known.size} classes dans les feuilles, ${cls.length} citées dans le code, ${co.size} paires « même élément », ${chain.size} paires « même lignée » sur ${(cls.length * (cls.length - 1)) / 2}`);
