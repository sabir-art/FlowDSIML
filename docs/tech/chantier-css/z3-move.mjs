// Z3 : rend à leur feuille les règles de maquette-ajouts.css dont la classe est déjà définie dans une feuille de zone.
// Une règle n'est déplacée que si :
//  1. sa classe cible est définie dans une seule autre feuille de l'app (sa propriétaire) ;
//  2. tout morceau JS qui cite la classe charge forcément la feuille construite de la propriétaire (manifeste du build) ;
//  3. aucune règle de même force ne peut lui disputer une propriété, hors de la feuille d'arrivée et hors des règles
//     qui la précédaient déjà dans maquette-ajouts.css et les feuilles communes chargées avant.
// Les règles déplacées sont posées en tête de la feuille d'arrivée, dans leur ordre d'origine.
// Usage : node z3-move.mjs [--dry]
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseSelectors, analyse } from '/home/user/FlowDSIML/scripts/check-css-scope.mjs';
import { items, flatRules, conflict, makeMay, splitTop, blank, decls } from './css.mjs';
const S = '/tmp/claude-0/-home-user-FlowDSIML/ff964778-14ba-5b12-af5d-bece39197f54/scratchpad';
const SRC = '/home/user/FlowDSIML/apps/web/src'; const AJ = SRC + '/styles/maquette-ajouts.css'; const DIST = S + '/man-dist';
const DRY = process.argv.includes('--dry');
const J = (n) => JSON.parse(readFileSync(new URL(n, import.meta.url), 'utf8'));
const may = makeMay(J('./oracle-static.json'), J('./oracle-dom.json'), J('./reviewed.json'));
function* w(d, re) { for (const x of readdirSync(d).sort()) { const p = join(d, x); if (statSync(p).isDirectory()) yield* w(p, re); else if (re.test(x)) yield p; } }
// feuilles sources de l'app (hors maquette-ajouts) et classes qu'elles définissent
const sheets = [...w(SRC, /\.css$/)].filter((f) => f !== AJ);
const pkg = ['ui', 'orb', 'player-core'].flatMap((p) => [...w(`/home/user/FlowDSIML/packages/${p}/src`, /\.css$/)]);
const defIn = {};
for (const f of [...sheets, ...pkg]) for (const { selector } of parseSelectors(readFileSync(f, 'utf8'))) { const a = analyse(selector); if (a.defines) (defIn[a.defines] ??= new Set()).add(f); }
// build : morceaux JS, feuilles garanties par morceau, feuille construite qui contient une classe
const man = JSON.parse(readFileSync(DIST + '/.vite/manifest.json', 'utf8'));
const byFile = {}; for (const e of Object.values(man)) byFile[e.file] = e;
const guaranteed = (key, seen = new Set()) => { const e = man[key]; if (!e || seen.has(key)) return new Set(); seen.add(key); const out = new Set(e.css ?? []); for (const i of e.imports ?? []) for (const c of guaranteed(i, seen)) out.add(c); return out; };
const jsChunks = Object.entries(man).filter(([, e]) => e.file.endsWith('.js')).map(([k, e]) => ({ k, file: e.file, text: readFileSync(`${DIST}/${e.file}`, 'utf8'), css: guaranteed(k) }));
const cssAssets = readdirSync(DIST + '/assets').filter((f) => f.endsWith('.css')).map((f) => ({ file: 'assets/' + f, text: readFileSync(`${DIST}/assets/${f}`, 'utf8') }));
const word = (c) => new RegExp(`(?<![\\w-])${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`);
const assetOf = (cls) => cssAssets.filter((a) => !a.file.includes('/index-') && new RegExp(`\\.${cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(a.text)).map((a) => a.file);
// règles de maquette-ajouts, dans l'ordre
const css = readFileSync(AJ, 'utf8'); const top = items(css);
const mk = (it, ctx) => ({ sels: splitTop(blank(it.prelude), ',').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean), decls: decls(it.body), ctx });
const units = top.map((it, i) => ({ it, i, rules: it.kind === 'rule' ? [mk(it, '')] : it.kind === 'group' ? items(css, it.bodyStart, it.bodyEnd).filter((x) => x.kind === 'rule').map((x) => mk(x, it.prelude)) : [] }));
const why = {}; const note = (k) => (why[k] = (why[k] ?? 0) + 1);
for (const u of units) {
  u.dest = null; if (!u.rules.length) continue;
  const targets = new Set(u.rules.flatMap((r) => r.sels.map((s) => analyse(s).defines)));
  if (targets.has(null)) { note('cible sans classe'); continue; }
  const dests = new Set();
  for (const t of targets) { const d = [...(defIn[t] ?? [])]; dests.add(d.length === 1 && d[0].startsWith(SRC) ? d[0] : d.length === 0 ? 'aucune autre feuille' : d.length > 1 ? 'plusieurs feuilles' : 'feuille du socle'); }
  if (dests.size !== 1) { note('classes de feuilles différentes'); continue; }
  const d = [...dests][0]; if (!d.startsWith('/')) { note(d); continue; }
  if (/\/styles\/|\/app\.css$/.test(d)) { note('propriétaire = feuille commune (app.css, styles/)'); continue; }
  // 2. disponibilité
  let ok = true;
  for (const t of targets) { const assets = assetOf(t); const users = jsChunks.filter((c) => word(t).test(c.text)); if (assets.length !== 1 || !users.length || !users.every((c) => c.css.has(assets[0]))) { ok = false; break; } }
  if (!ok) { note('la feuille de la zone n’est pas toujours chargée là où la classe sert'); continue; }
  u.dest = d;
}
// 3. ordre : boucle jusqu'à stabilité
const others = [...sheets, ...pkg].map((f) => ({ f, rules: flatRules(readFileSync(f, 'utf8')) }));
for (let changed = true; changed; ) {
  changed = false;
  for (const u of units) { if (!u.dest) continue; let bad = null;
    for (const r of u.rules) {
      for (const o of others) { if (o.f === u.dest) continue; for (const k of o.rules) if (conflict(r, k, may)) { bad = `${relative(SRC, o.f)} : ${k.sels[0]}`; break; } if (bad) break; }
      if (!bad) for (const v of units) { if (v.i === u.i) continue; const later = v.i > u.i; if ((v.dest === null && later) || (v.dest && v.dest !== u.dest)) for (const k of v.rules) if (conflict(r, k, may)) { bad = `maquette-ajouts : ${k.sels[0]}`; break; } if (bad) break; }
      if (bad) break; }
    if (bad) { u.dest = null; u.bad = bad; note('ordre : une règle de même force pourrait passer devant'); changed = true; } }
}
const moved = units.filter((u) => u.dest); const by = {};
for (const u of moved) (by[u.dest] ??= []).push(u);
console.log(`${units.filter((u) => u.rules.length).length} blocs de règles ; ${moved.length} déplacés`);
for (const [f, l] of Object.entries(by)) console.log(`  ${relative(SRC, f)} : ${l.length} (${l.reduce((n, u) => n + u.it.raw.trim().split('\n').length, 0)} lignes)`);
console.log('laissés :'); for (const [k, n] of Object.entries(why).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)} ${k}`);
if (!DRY) {
  writeFileSync(AJ, units.filter((u) => !u.dest).map((u) => u.it.raw + (u.it.trail ?? '')).join('').replace(/\s*$/, '\n'));
  for (const [f, l] of Object.entries(by)) { const cur = readFileSync(f, 'utf8'); const head = '/* ===== Compléments à la maquette (venus de styles/maquette-ajouts.css), à garder en tête de feuille ===== */\n' + l.map((u) => u.it.raw).join('').replace(/^\s+/, '').replace(/\s*$/, '\n') + '\n';
    if (/^\s*(\/\*[\s\S]*?\*\/\s*)?@import/.test(cur)) throw new Error('feuille à @import : ' + f); writeFileSync(f, head + cur); }
  writeFileSync(new URL('./z3-moved.json', import.meta.url), JSON.stringify(moved.map((u) => ({ dest: relative(SRC, u.dest), sel: u.rules[0]?.sels[0] }))));
}
