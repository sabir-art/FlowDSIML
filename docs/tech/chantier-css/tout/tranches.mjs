// tranches.mjs feuille "ligne:nom.css,ligne:nom.css" "Titre" [desc.json] : coupe une feuille en tranches consécutives,
// sans déplacer une seule règle. La feuille devient un sommaire : ses @import d'origine, puis un @import par tranche.
// « ligne » = ligne de la première règle de la tranche (son commentaire de tête la suit).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, basename } from 'node:path';
import { items } from './css.mjs';
const [, , F, C, TITLE, DESC] = process.argv; const css = readFileSync(F, 'utf8'); const dir = dirname(F);
const desc = DESC ? JSON.parse(readFileSync(DESC, 'utf8')) : {};
const cuts = C.split(',').map((x) => { const [l, f] = x.split(':'); return [+l, f]; });
const lineOf = (p) => css.slice(0, p).split('\n').length;
const top = items(css); const head = []; const parts = cuts.map(([, f]) => ({ f, text: '' })); let cur = -1;
for (const it of top) {
  if (it.kind === 'stmt' && /^@import/.test(it.prelude.trim())) { if (cur >= 0) throw new Error('@import après une règle'); head.push(it.prelude.trim().replace(/;?$/, ';')); continue; }
  const line = lineOf(it.start + (it.raw.length - it.raw.trimStart().length) + (it.lead ? 0 : 0)); const ruleLine = lineOf(it.bodyStart ?? it.start + it.raw.length) ;
  while (cur + 1 < cuts.length && cuts[cur + 1][0] <= ruleLine) cur++;
  if (cur < 0) throw new Error('règle avant la première tranche, ligne ' + line);
  parts[cur].text += it.raw + (it.trail ?? '');
}
for (const p of parts) writeFileSync(`${dir}/${p.f}`, p.text.replace(/^\s+/, '').replace(/\s*$/, '\n'));
const first = /^\/\*[\s\S]*?\*\//.exec(css)?.[0];
writeFileSync(F, `/* ${TITLE} : sommaire. Les règles sont dans les feuilles ci-dessous, dans leur ordre d'origine :
   ne pas changer l'ordre des imports. Une règle nouvelle va dans la feuille de sa famille (docs/tech/css-ou-ranger.md) :
${parts.map((p) => `   - ${p.f}${desc[p.f] ? ' : ' + desc[p.f] : ''}`).join('\n')} */
${[...head, ...parts.map((p) => `@import './${p.f}';`)].join('\n')}
`);
console.log(parts.map((p) => `${p.f} ${p.text.trim().split('\n').length}`).join('  '), '| imports gardés :', head.length);
