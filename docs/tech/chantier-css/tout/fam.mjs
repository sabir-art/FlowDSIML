// Famille d'une règle, d'après la carte { "feuille.css": ["préfixe", …, "*"] }.
// Un préfixe peut être long (« insp-anim ») : le plus long qui convient l'emporte. « * » = la feuille du reste.
import { classesOf, splitTop, blank, flatRules, subject } from './css.mjs';
import { readFileSync } from 'node:fs';
const COMMON = process.env.COMMUNES ? new Set(JSON.parse(readFileSync(process.env.COMMUNES, 'utf8'))) : null;
/** Classes définies (cible d'une règle) dans une feuille. */
export const defsOf = (css) => { const d = new Set(); for (const r of flatRules(css)) for (const x of r.sels) { const c = classesOf(subject(x))[0]; if (c) d.add(c); } return d; };
export function makeFamily(files, defs = null) {
  const keys = {}; let rest = null;
  for (const [f, ps] of Object.entries(files)) for (const p of ps) { if (p === '*') rest = f; else keys[p] = f; }
  const K = Object.keys(keys).sort((a, b) => b.length - a.length);
  const own = (c) => K.find((k) => c === k || c.startsWith(k + '-') || c.startsWith(k + '_'));
  const famOf = (c) => own(c) ?? c.split(/[-_]/)[0];
  function family(prelude) {
    if (prelude.startsWith('@keyframes')) return famOf(prelude.split(/\s+/)[1]);
    const first = splitTop(blank(prelude), ',')[0];
    const cs = classesOf(first).filter((c) => c !== 'mk');
    let o = '', d = 0; for (const ch of first) { if (ch === '(' || ch === '[') d++; if (d === 0) o += ch; if (ch === ')' || ch === ']') d--; }
    const t = classesOf(o.trim().split(/\s*[>+~]\s*|\s+/).pop())[0];
    // classe commune (maquettes, socle) ou fd-* adaptée par une classe de la zone : la règle suit sa première classe,
    // pour rester dans la feuille qui définit cette classe (c'est ce que le garde permet)
    if (COMMON && t && (COMMON.has(t) || t.startsWith('fd-'))) { const f = classesOf(o).filter((c) => c !== 'mk')[0]; if (f && f !== t && !f.startsWith('fd-') && !COMMON.has(f) && (!defs || defs.has(f))) return own(f) ?? famOf(f); }
    if (t && own(t)) return own(t);
    if (process.env.NEAR) { const n = [...cs].reverse().find((c) => own(c)); if (n) return own(n); }
    return cs.length ? famOf(cs[0]) : '(aucune)';
  }
  const fileOf = (fam) => keys[fam] ?? rest;
  return { family, fileOf, rest };
}
