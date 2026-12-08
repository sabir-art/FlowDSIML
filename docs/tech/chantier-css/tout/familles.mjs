// Écrit scripts/css-familles.json : la carte des familles de chaque feuille découpée (référence du garde).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const R = '/home/user/FlowDSIML/'; const J = (f) => JSON.parse(readFileSync(f, 'utf8'));
const out = {};
out['apps/web/src/pages/editor/editor.css'] = J(R + 'docs/tech/chantier-css/carte-fichiers.json');
out['apps/web/src/pages/editor/editor.css']['panels/panels.css'].unshift('hs-ai-mention'); // repère « IA » du panneau Hotspot, posé par panels
out['apps/web/src/pages/demos/demos.css'] = J(R + 'docs/tech/chantier-css/demos/carte-fichiers.json');
out['packages/ui/src/base.css'] = J(new URL('./cartes/base.json', import.meta.url)); // tranches consécutives, sans préfixe de fichier
for (const line of readFileSync(new URL('./sheets.txt', import.meta.url), 'utf8').trim().split('\n')) {
  const [n, path, , pre, sub] = line.split('|');
  if (!existsSync(R + path) || !/@import/.test(readFileSync(R + path, 'utf8'))) continue; // pas encore découpée
  const carte = J(new URL(`./cartes/${n}.json`, import.meta.url)); const o = {};
  // feuilles dans l'ordre des @import du sommaire
  const order = [...readFileSync(R + path, 'utf8').matchAll(/@import '\.\/([^']+)';/g)].map((m) => m[1]);
  const name = (f) => (sub ? sub + '/' : '') + pre + f;
  for (const f of Object.keys(carte).sort((a, b) => order.indexOf(name(a)) - order.indexOf(name(b)))) if (order.includes(name(f))) o[name(f)] = carte[f];
  out[path] = o;
}
const body = Object.entries(out).map(([k, v]) => `  ${JSON.stringify(k)}: {\n${Object.entries(v).map(([f, ps]) => `    ${JSON.stringify(f)}: ${JSON.stringify(ps)}`).join(',\n')}\n  }`).join(',\n');
writeFileSync(R + 'scripts/css-familles.json', `{\n${body}\n}\n`);
console.log(Object.keys(out).length, 'sommaires');
