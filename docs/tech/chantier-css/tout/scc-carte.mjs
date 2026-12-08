// scc-carte.mjs feuille profondeur zone coupes [max] : carte des familles quand des règles se croisent.
// Les familles dont les contraintes d'ordre forment une boucle restent dans la même feuille ; les autres sont
// rangées dans l'ordre imposé, par section d'origine, en feuilles de MAX lignes au plus.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const [, , F, D, Z, C, M] = process.argv; const MAX = +(M ?? 540); const T = process.env.SCC_TMP ?? '/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad/css/work/';
const env = { ...process.env };
execFileSync('node', ['autocarte.mjs', F, D, Z, C], { env: { ...env, FAMS: T + 'fams.json' }, stdio: ['ignore', 'ignore', 'inherit'] });
const { groups, votes, sections } = JSON.parse(readFileSync(T + 'fams.json', 'utf8'));
const roots = Object.keys(groups); const fine = { 'f0.css': ['*'] }; roots.forEach((r, n) => { fine[`f${n + 1}.css`] = groups[r]; });
writeFileSync(T + 'fine.json', JSON.stringify(fine));
execFileSync('node', ['regroup.mjs', F, T + 'x.css', T + 'fine.json'], { env: { ...env, CIBLE: '1', ORACLE: process.env.PRUDENT ? '' : '1', GRAPH: T + 'graph.json' }, stdio: ['ignore', 'ignore', 'inherit'] });
const { N, E } = JSON.parse(readFileSync(T + 'graph.json', 'utf8'));
const nodes = Object.keys(N); const out = Object.fromEntries(nodes.map((n) => [n, new Set()]));
for (const k of Object.keys(E)) { const [a, b] = k.split('|'); out[a].add(b); }
// composantes fortement connexes (Tarjan, itératif simple par récursion)
const comp = {}; const comps = []; { let idx = 0; const num = {}, low = {}, st = [], on = new Set();
  const dfs = (v) => { num[v] = low[v] = idx++; st.push(v); on.add(v); for (const w of out[v]) { if (num[w] === undefined) { dfs(w); low[v] = Math.min(low[v], low[w]); } else if (on.has(w)) low[v] = Math.min(low[v], num[w]); }
    if (low[v] === num[v]) { const c = []; let w; do { w = st.pop(); on.delete(w); c.push(w); } while (w !== v); const id = comps.length; comps.push(c); for (const x of c) comp[x] = id; } };
  for (const v of nodes) if (num[v] === undefined) dfs(v); }
// PREF=fichier.json { "feuille.css": ["préfixe", …, "*"] } : feuille souhaitée de chaque famille (le plus long préfixe l'emporte)
const PREF = process.env.PREF ? JSON.parse(readFileSync(process.env.PREF, 'utf8')) : null;
const prefOf = (k) => { let best = null, bf = null, rest = null; for (const [f, ps] of Object.entries(PREF)) for (const p of ps) { if (p === '*') rest = f; else if ((k === p || k.startsWith(p + '-') || k.startsWith(p + '_')) && (!best || p.length > best.length)) { best = p; bf = f; } } return bf ?? rest; };
const secOf = (file) => { if (PREF) return file === 'f0.css' ? prefOf('') : prefOf(fine[file][0]); if (file === 'f0.css') return sections[0]; const r = roots[+file.slice(1, -4) - 1]; return Object.entries(votes[r] ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] ?? sections[0]; };
const info = comps.map((c, id) => { const v = {}; let lines = 0, first = 1e9; for (const f of c) { lines += N[f].lines; first = Math.min(first, N[f].first); v[secOf(f)] = (v[secOf(f)] ?? 0) + N[f].lines; } return { id, files: c, lines, first, sec: Object.entries(v).sort((a, b) => b[1] - a[1])[0][0] }; });
const cout = info.map(() => new Set()); const indeg = info.map(() => 0);
for (const k of Object.keys(E)) { const [a, b] = k.split('|'); const x = comp[a], y = comp[b]; if (x !== y && !cout[x].has(y)) { cout[x].add(y); indeg[y]++; } }
// ordre : on vide la section en cours tant qu'une de ses composantes est prête ; sinon on passe à la section
// qui peut sortir le plus de lignes d'affilée
const order = []; const left = new Set(info.map((c) => c.id)); let cur = null;
const drain = (sec, deg, rest) => { let n = 0; const d = [...deg]; const r = new Set(rest); for (;;) { const k = [...r].filter((i) => d[i] === 0 && info[i].sec === sec).sort((a, b) => info[a].first - info[b].first)[0]; if (k === undefined) return n; n += info[k].lines; r.delete(k); for (const y of cout[k]) d[y]--; } };
while (left.size) { let ready = [...left].filter((i) => indeg[i] === 0); if (!ready.length) throw new Error('boucle inattendue');
  if (!ready.some((i) => info[i].sec === cur)) { const secs = [...new Set(ready.map((i) => info[i].sec))]; cur = secs.map((x) => [x, drain(x, indeg, left)]).sort((a, b) => b[1] - a[1])[0][0]; }
  ready = ready.filter((i) => info[i].sec === cur).sort((a, b) => info[a].first - info[b].first);
  const k = ready[0]; order.push(k); left.delete(k); for (const y of cout[k]) indeg[y]--; }
// suites de même section ; une suite courte rejoint la feuille d'avant ; une feuille ne dépasse pas MAX
const SMALL = +(process.env.SMALL ?? 40); const files = []; let f = null; const runs = [];
for (const k of order) { const c = info[k]; if (!runs.length || runs.at(-1).sec !== c.sec) runs.push({ sec: c.sec, lines: 0, comps: [] }); runs.at(-1).comps.push(c); runs.at(-1).lines += c.lines; }
for (const r of runs) { const glue = f && r.lines < SMALL && f.lines + r.lines <= MAX;
  for (const c of r.comps) { if (!f || (!glue && c === r.comps[0]) || f.lines + c.lines > MAX) { f = { lines: 0, comps: [], by: {} }; files.push(f); } f.comps.push(c); f.lines += c.lines; f.by[c.sec] = (f.by[c.sec] ?? 0) + c.lines; } }
for (const x of files) x.sec = Object.entries(x.by).sort((a, b) => b[1] - a[1])[0][0];
const used = {}; const carte = {};
for (const x of files) { const base = x.sec.replace(/\.css$/, ''); used[base] = (used[base] ?? 0) + 1; x.name = used[base] === 1 ? `${base}.css` : used[base] === 2 ? `${base}-suite.css` : `${base}-suite-${used[base] - 1}.css`; carte[x.name] = x.comps.flatMap((c) => c.files.flatMap((p) => fine[p])); }
const big = info.filter((c) => c.files.length > 1).sort((a, b) => b.lines - a.lines);
console.error(`${nodes.length} familles, ${comps.length} composantes ; boucles : ${big.slice(0, 6).map((c) => `${c.lines} l. (${c.files.length} familles)`).join(', ') || 'aucune'}`);
console.error(files.map((x) => `${x.name}≈${x.lines}${x.lines > MAX ? ' TROP LONG' : ''}`).join('  '));
if (process.env.DETAIL) for (const x of files) { const p = {}; for (const c of x.comps) for (const pf of c.files) { const a = (fine[pf][0] === '*' ? '(reste)' : fine[pf][0].split(/[-_]/)[0]); p[a] = (p[a] ?? 0) + N[pf].lines; } console.error(x.name.padEnd(26), String(x.lines).padStart(4), Object.entries(p).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([a, n]) => `${a}:${n}`).join(' ')); }
console.log(JSON.stringify(carte));
