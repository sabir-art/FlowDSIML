// coupes.mjs feuille [max] : endroits où couper une feuille en tranches consécutives sans mettre une classe à cheval
// (classe « définie » au sens du garde : première classe de la cible ; fd-* ignorées). Rien n'est déplacé.
import { readFileSync } from 'node:fs';
import { items } from './css.mjs';
import { parseSelectors, analyse } from '/home/user/FlowDSIML/scripts/check-css-scope.mjs';
const css = readFileSync(process.argv[2], 'utf8'); const MAX = +(process.argv[3] ?? 600);
const top = items(css); const lineOf = (p) => css.slice(0, p).split('\n').length;
const defs = top.map((it) => { let sels = []; try { sels = parseSelectors(it.raw); } catch { sels = []; } return new Set(sels.map((s) => analyse(s.selector).defines).filter((c) => c && !c.startsWith('fd-'))); });
const first = {}, last = {}; defs.forEach((d, i) => { for (const c of d) { first[c] ??= i; last[c] = i; } });
// coupe avant l'élément i : interdite si une classe a first < i <= last
const span = new Array(top.length + 1).fill(0); for (const c of Object.keys(first)) for (let i = first[c] + 1; i <= last[c]; i++) span[i]++;
const legal = []; for (let i = 1; i < top.length; i++) if (span[i] === 0) legal.push(i);
const startLine = (i) => lineOf(top[i].start + (top[i].raw.length - top[i].raw.trimStart().length));
const total = css.split('\n').length; const cuts = legal.map(startLine);
console.log(`${total} lignes, ${top.length} éléments, ${legal.length} coupes possibles`);
// tranches : la plus longue possible sous MAX
const parts = []; let from = 1; while (total - from + 1 > MAX) { const ok = cuts.filter((l) => l > from && l - from <= MAX); if (!ok.length) { const nx = cuts.find((l) => l > from); parts.push([from, (nx ?? total + 1) - 1, 'TROP LONG']); if (!nx) { from = total + 1; break; } from = nx; continue; } const l = ok.at(-1); parts.push([from, l - 1]); from = l; }
if (from <= total) parts.push([from, total]);
console.log(parts.map(([a, b, x]) => `${a}–${b} (${b - a + 1}${x ? ' ' + x : ''})`).join('  '));
if (process.env.ALL) console.log(cuts.join(' '));
if (process.env.WHY) { const i = top.findIndex((_, k) => startLine(k) >= +process.env.WHY); console.log(Object.keys(first).filter((c) => first[c] < i && last[c] >= i).map((c) => `${c}:${startLine(first[c])}–${startLine(last[c])}`).join('  ')); }
