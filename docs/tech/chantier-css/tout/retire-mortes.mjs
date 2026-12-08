// retire-mortes.mjs feuille classe1,classe2 [--ecrire] : retire les règles qui exigent une classe morte.
// Une liste de sélecteurs ne perd que ses sélecteurs morts ; un bloc @media vidé disparaît.
import { readFileSync, writeFileSync } from 'node:fs';
import { items, classesOf, splitTop, blank } from './css.mjs';
const [, , F, L, WRITE] = process.argv; const dead = new Set(L.split(',')); const css = readFileSync(F, 'utf8');
const isDead = (sel) => { let o = '', d = 0; for (const ch of sel) { if (ch === '(') d++; if (d === 0) o += ch; if (ch === ')') d--; } return classesOf(o).some((c) => dead.has(c)); };
let removed = 0, trimmed = 0;
const rule = (it) => { // texte gardé d'une règle (ou '' si retirée)
  const sels = splitTop(blank(it.prelude), ','); const keep = sels.filter((s) => !isDead(s));
  if (keep.length === sels.length) return it.raw; if (!keep.length) { removed++; return ''; }
  // liste mixte : on garde les sélecteurs vivants, tels qu'ils sont écrits
  trimmed++; const raw = splitTop(it.prelude, ','); const keptRaw = raw.filter((_, i) => !isDead(sels[i]));
  const at = it.raw.indexOf(it.prelude); if (at < 0 || raw.length !== sels.length) throw new Error('liste mixte illisible : ' + it.prelude.replace(/\s+/g, ' '));
  return it.raw.slice(0, at) + keptRaw.map((x) => x.trim()).join(',\n') + ' ' + it.raw.slice(at + it.prelude.length).replace(/^\s*/, '');
};
let out = '';
for (const it of items(css)) {
  if (it.kind === 'rule') out += rule(it);
  else if (it.kind === 'group') { const inner = items(css, it.bodyStart, it.bodyEnd); const kept = inner.map((x) => (x.kind === 'rule' ? rule(x) : x.raw)); if (kept.every((x) => x === '')) { removed++; continue; } out += kept.join('') === inner.map((x) => x.raw).join('') ? it.raw : css.slice(it.start, it.bodyStart) + kept.join('') + css.slice(it.bodyEnd, it.end ?? it.start + it.raw.length); }
  else out += it.raw;
}
out += items(css).at(-1)?.trail ?? '';
console.log(`${F.split('/').pop()} : ${removed} règle(s) ou bloc(s) retiré(s), ${trimmed} liste(s) raccourcie(s), ${css.split('\n').length - out.split('\n').length} lignes en moins`);
if (WRITE) writeFileSync(F, out.replace(/^\s+/, '').replace(/\n{3,}/g, '\n\n'));
