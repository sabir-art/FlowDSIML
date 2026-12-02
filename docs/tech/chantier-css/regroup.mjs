// Regroupe les règles d'une feuille par préfixe, sans inverser deux règles qui peuvent se disputer une propriété.
// Usage : node regroup.mjs entrée.css sortie.css fichiers.json   (fichiers.json : { "fichier": ["préfixe", …] } dans l'ordre des lots faits)
import { readFileSync, writeFileSync } from 'node:fs';
import { items, classesOf, splitTop, blank, decls, conflict, makeMay } from './css.mjs';
const J = (n) => JSON.parse(readFileSync(new URL(n, import.meta.url), 'utf8'));
const may = makeMay(J('./oracle-static.json'), J('./oracle-dom.json'), J('./reviewed.json'));
const [, , IN, OUT, MAP] = process.argv;
const css = readFileSync(IN, 'utf8');
const files = JSON.parse(readFileSync(MAP, 'utf8'));
const rest = Object.entries(files).find(([, ps]) => ps.includes('*'))?.[0];
const fileOf = new Proxy({}, { get: (t, k) => t[k] ?? rest, has: (t, k) => k in t || !!rest }); for (const [f, ps] of Object.entries(files)) for (const p of ps) if (p !== '*') fileOf[p] = f;
export const pref = (c) => c.split(/[-_]/)[0];
const OWN = {}; for (const ps of Object.values(files)) for (const p of ps) if (p !== '*') OWN[p] = 1;
export function family(prelude) {
  if (prelude.startsWith('@keyframes')) return pref(prelude.split(/\s+/)[1]);
  const first = splitTop(blank(prelude), ',')[0];
  const cs = classesOf(first).filter((c) => c !== 'mk');
  // E3 (CIBLE=1) : une règle dont la cible porte un préfixe qui a sa feuille va dans cette feuille
  if (process.env.CIBLE) { let o = '', d = 0; for (const ch of first) { if (ch === '(' || ch === '[') d++; if (d === 0) o += ch; if (ch === ')' || ch === ']') d--; }
    const t = classesOf(o.trim().split(/\s*[>+~]\s*|\s+/).pop())[0]; if (t && t !== 'mk' && Object.prototype.hasOwnProperty.call(OWN, pref(t))) return pref(t); }
  return cs.length ? pref(cs[0]) : '(aucune)';
}
// 1. Éléments de premier niveau ; les blocs @media… sont scindés en un bloc par suite de règles du même préfixe
const units = []; // { text, fam, rules:[{sels,decls,ctx}] }
const top = items(css);
const trail = top.at(-1)?.trail ?? '';
const mkRule = (it, ctx) => ({ sels: splitTop(blank(it.prelude), ',').map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean), decls: decls(it.body), ctx });
for (const it of top) {
  if (it.kind === 'rule') units.push({ text: it.raw, fam: family(it.prelude), rules: [mkRule(it, '')] });
  else if (it.kind === 'at' || it.kind === 'stmt') units.push({ text: it.raw, fam: family(it.prelude), rules: [] });
  else if (it.kind === 'group') {
    const inner = items(css, it.bodyStart, it.bodyEnd);
    if (inner.some((x) => x.kind !== 'rule')) throw new Error('bloc imbriqué non géré : ' + it.prelude);
    const head = css.slice(it.start, it.bodyStart); // commentaires de tête + « @media (…) { »
    const runs = [];
    for (const x of inner) { const f = family(x.prelude); if (runs.length && runs.at(-1).fam === f) runs.at(-1).list.push(x); else runs.push({ fam: f, list: [x] }); }
    runs.forEach((run, n) => {
      const open = n === 0 ? head : '\n' + head.slice(head.lastIndexOf('@'));
      units.push({ text: open + run.list.map((x) => x.raw).join('') + '\n}', fam: run.fam, media: it.prelude.replace(/\s+/g, ' '), rules: run.list.map((x) => mkRule(x, it.prelude)) });
    });
  } else throw new Error('reste non géré : ' + it.raw.slice(0, 40));
}
// 2. Nœuds : un par fichier de destination déjà traité ; les autres éléments restent seuls
units.forEach((u, i) => { u.i = i; u.file = fileOf[u.fam] ?? null; });
// 3. Arêtes : paires dont l'ordre compte (prudence : mêmes force, pseudo-élément et groupe de propriétés)
const edges = []; // [i, j] i avant j
for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
  let hit = null;
  for (const r1 of units[i].rules) { for (const r2 of units[j].rules) { hit = conflict(r1, r2, may); if (hit) break; } if (hit) break; }
  if (hit) edges.push([i, j, hit]);
}
// Tri topologique stable de groupes (clé → membres), premier apparu d'abord
function topo(keys, keyOf, label) {
  const first = {}; units.forEach((u) => { const k = keyOf(u); if (k !== undefined && !(k in first)) first[k] = u.i; });
  const out = new Map(keys.map((k) => [k, new Set()])); const indeg = Object.fromEntries(keys.map((k) => [k, 0])); const why = {};
  for (const [i, j, hit] of edges) { const a = keyOf(units[i]), b = keyOf(units[j]); if (a === undefined || b === undefined || a === b) continue; if (!out.get(a).has(b)) { out.get(a).add(b); indeg[b]++; } (why[`${a}→${b}`] ??= []).push([i, j, hit]); }
  const order = []; const left = new Set(keys);
  while (left.size) {
    const ready = [...left].filter((k) => indeg[k] === 0).sort((x, y) => first[x] - first[y]);
    if (!ready.length) {
      // cycle : on l'affiche
      console.error(`CYCLE (${label}) entre : ${[...left].slice(0, 12).join(', ')}`);
      const seen = new Set();
      for (const a of left) for (const b of out.get(a)) if (left.has(b) && out.get(b).has(a) && !seen.has(`${b}|${a}`)) {
        seen.add(`${a}|${b}`);
        const ab = why[`${a}→${b}`], ba = why[`${b}→${a}`];
        const [k, list] = process.env.MAJ ? (ab.length > ba.length ? [`${a} avant ${b}`, ab] : [`${b} avant ${a}`, ba]) : ab.length <= ba.length ? [`${a} avant ${b}`, ab] : [`${b} avant ${a}`, ba];
        console.error(`  ${a} ⇄ ${b} : ${ab.length} paires dans un sens, ${ba.length} dans l'autre. Sens minoritaire (${k}) :`);
        for (const [, , hit] of list.slice(0, 15)) console.error(`     « ${hit.s1} » avant « ${hit.s2} » (${hit.props.slice(0, 3).join(', ')})`);
      }
      // plus court cycle, avec les paires de chaque arête
      let best = null;
      for (const start of left) { const prev = new Map([[start, null]]); const q = [start]; let found = null;
        while (q.length && !found) { const x = q.shift(); for (const y of out.get(x)) { if (!left.has(y)) continue; if (y === start) { found = x; break; } if (!prev.has(y)) { prev.set(y, x); q.push(y); } } }
        if (found) { const path = [start]; const back = []; for (let x = found; x !== null; x = prev.get(x)) back.push(x); const cyc = [...back.reverse()]; if (!best || cyc.length < best.length) best = cyc; } }
      if (best) { console.error(`  plus court cycle : ${best.join(' → ')} → ${best[0]}`);
        best.forEach((a, n) => { const b = best[(n + 1) % best.length]; const list = why[`${a}→${b}`]; console.error(`  ${a} avant ${b} : ${list.length} paire(s)`); for (const [, , hit] of list.slice(0, 12)) console.error(`     « ${hit.s1} » avant « ${hit.s2} » (${hit.props.slice(0, 3).join(', ')})`); }); }
      process.exit(2);
    }
    const k = ready[0]; order.push(k); left.delete(k); for (const b of out.get(k)) indeg[b]--;
  }
  return order;
}
const nodeKey = (u) => (u.file ? `F:${u.file}` : `U:${u.i}`);
const nodes = [...new Set(units.map(nodeKey))];
const order = topo(nodes, nodeKey, 'fichiers');
const result = [];
for (const n of order) {
  const members = units.filter((u) => nodeKey(u) === n);
  if (!n.startsWith('F:')) { result.push(...members); continue; }
  // à l'intérieur d'un fichier : un bloc par préfixe, dans l'ordre de files[fichier] si possible
  const fams = [...new Set(members.map((u) => u.fam))];
  // Préfixes dont les contraintes se croisent (cycle) : ils restent mêlés, dans leur ordre d'origine
  const g = new Map(fams.map((f) => [f, new Set()]));
  for (const [i, j] of edges) { const a = units[i], b = units[j]; if (nodeKey(a) === n && nodeKey(b) === n && a.fam !== b.fam) g.get(a.fam).add(b.fam); }
  const comp = {}; { let idx = 0; const st = [], on = new Set(), low = {}, num = {};
    const dfs = (v) => { num[v] = low[v] = idx++; st.push(v); on.add(v); for (const w of g.get(v)) { if (num[w] === undefined) { dfs(w); low[v] = Math.min(low[v], low[w]); } else if (on.has(w)) low[v] = Math.min(low[v], num[w]); } if (low[v] === num[v]) { const c = []; let w; do { w = st.pop(); on.delete(w); c.push(w); } while (w !== v); const name = c.sort().join('+'); for (const x of c) comp[x] = name; } };
    for (const f of fams) if (num[f] === undefined) dfs(f); }
  const groups = [...new Set(fams.map((f) => comp[f]))];
  for (const k of groups) if (k.includes('+')) console.log(`  ${n} : préfixes laissés mêlés (contraintes croisées) : ${k}`);
  const inner = topo(groups, (u) => (nodeKey(u) === n ? comp[u.fam] : undefined), n);
  for (const k of inner) result.push(...members.filter((u) => comp[u.fam] === k));
}
// 4. Écriture ; deux blocs @media voisins, même condition et même préfixe, sont réunis
let text = '';
let prev = null;
for (const u of result) {
  if (prev && u.media && prev.media === u.media && prev.fam === u.fam && !/\/\*/.test(u.text.slice(0, u.text.indexOf('@')))) {
    text = text.replace(/\n?\}\s*$/, '') + u.text.slice(u.text.indexOf('{') + 1);
  } else text += u.text;
  prev = u;
}
writeFileSync(OUT, text + trail);
const moved = result.filter((u, k) => u.i !== k).length;
console.log(`${units.length} éléments, ${edges.length} paires dont l'ordre compte, ${moved} éléments déplacés`);
