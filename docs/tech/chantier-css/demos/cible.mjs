// Préfixe de la classe cible de chaque règle (au sens du garde), avec le nombre de règles et les lignes extrêmes
import { readFileSync } from 'node:fs';
import { flatRules, classesOf, subject, pref } from './css.mjs';
const css = readFileSync(process.argv[2], 'utf8');
const lineOf = (p) => css.slice(0, p).split('\n').length;
const fam = {};
for (const r of flatRules(css)) for (const s of r.sels) {
  const c = classesOf(subject(s))[0]; const k = c ? pref(c) : '(sans classe) ' + s.slice(0, 40);
  const l = lineOf(r.it.start ?? 0); (fam[k] ??= { n: 0, min: 1e9, max: 0, cls: new Set() }); fam[k].n++; fam[k].min = Math.min(fam[k].min, l); fam[k].max = Math.max(fam[k].max, l); if (c) fam[k].cls.add(c);
}
for (const [k, v] of Object.entries(fam).sort((a, b) => a[1].min - b[1].min)) console.log(k.padEnd(14), String(v.n).padStart(4), `${v.min}–${v.max}`.padEnd(12), [...v.cls].slice(0, 6).join(' '));
