// E2 : découpe une feuille déjà regroupée en une feuille par famille, et en fait un sommaire d'@import.
// Usage : node split-gen.mjs carte.json e1.css dossier-sortie nom-du-sommaire.css "Titre" [desc.json]
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { items } from './css.mjs';
import { makeFamily, defsOf } from './fam.mjs';
const [, , MAP, IN, DIR, SUM, TITLE, DESC] = process.argv;
const css = readFileSync(IN, 'utf8'); const files = JSON.parse(readFileSync(MAP, 'utf8'));
const desc = DESC ? JSON.parse(readFileSync(DESC, 'utf8')) : {};
const { family, fileOf } = makeFamily(files, defsOf(css));
for (const f of Object.keys(files)) { const m = /^(.*)-suite(-\d+)?\.css$/.exec(f); if (m && !desc[f]) desc[f] = `suite de ${m[1]}.css, placée ici parce que l'ordre des règles l'exige`; }
// sans description écrite : les préfixes de classes de la feuille
for (const [f, ps] of Object.entries(files)) if (!desc[f]) { const p = [...new Set(ps.filter((k) => k !== '*').map((k) => k.split(/[-_]/)[0]))]; desc[f] = `classes ${p.slice(0, 12).join(', ')}${p.length > 12 ? '…' : ''}${ps.includes('*') ? ' et le reste' : ''}`; }
const PRE = process.env.PREFIX ?? ''; const SUB = process.env.SUB ? process.env.SUB + '/' : '';
const order = []; const text = {};
for (const it of items(css)) {
  const fam = it.kind === 'group' ? family(items(css, it.bodyStart, it.bodyEnd)[0].prelude) : family(it.prelude);
  const f = fileOf(fam); if (!f) throw new Error('famille sans feuille : ' + fam);
  if (order.at(-1) !== f) { if (order.includes(f)) throw new Error('bloc non contigu : ' + f + ' (famille ' + fam + ')'); order.push(f); text[f] = ''; }
  text[f] += it.raw + (it.trail ?? '');
}
rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR + '/' + SUB, { recursive: true });
if (!SUB && order.some((f) => PRE + f === SUM)) throw new Error('une feuille porte le nom du sommaire');
for (const f of order) writeFileSync(DIR + '/' + SUB + PRE + f, text[f].replace(/^\s+/, '').replace(/\s*$/, '\n'));
writeFileSync(DIR + '/' + SUM, `/* ${TITLE} : sommaire. Une feuille par famille de classes.
   L'ordre des imports est l'ordre prouvé des règles : ne pas le changer sans preuve.
   Une règle nouvelle va dans la feuille de sa famille (docs/tech/css-ou-ranger.md) :
${order.map((f) => `   - ${SUB}${PRE}${f}${desc[f] ? ' : ' + desc[f] : ''}`).join('\n')} */
${order.map((f) => `@import './${SUB}${PRE}${f}';`).join('\n')}
`);
console.log(order.map((f) => `${f} ${text[f].split('\n').length}`).join('  '));
