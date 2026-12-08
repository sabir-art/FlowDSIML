// Une découpe déplace des écarts connus (socle, éléments nus) vers les nouvelles feuilles : la liste suit,
// sans rien ajouter. Usage : node deplace-ecarts.mjs <ancienne feuille> ; refuse si le nombre d'écarts change.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const R = '/home/user/FlowDSIML/'; const old = process.argv[2]; const P = R + 'scripts/css-ecarts.json';
const known = JSON.parse(readFileSync(P, 'utf8'));
let out = ''; try { out = execFileSync('node', [R + 'scripts/check-css-scope.mjs'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = (e.stdout ?? '') + (e.stderr ?? ''); }
const fresh = { socle: [], nus: [] };
for (const l of out.split('\n')) { let m = /^NOUVEL ÉCART {2}socle : classe fd-\* stylée seule hors de packages\/ui : (.*)$/.exec(l); if (m) fresh.socle.push(m[1]); m = /^NOUVEL ÉCART {2}élément nu stylé hors de packages\/ui : (.*)$/.exec(l); if (m) fresh.nus.push(m[1]); }
let moved = 0;
for (const key of ['socle', 'nus']) for (const e of fresh[key]) { const sel = e.slice(e.indexOf(' | ') + 3); const i = known[key].indexOf(`${old} | ${sel}`); if (i < 0) { console.log(`PAS UN DÉPLACEMENT : ${key} ${e}`); process.exit(1); } known[key][i] = e; moved++; }
for (const key of ['socle', 'nus']) known[key].sort();
const obj = (o) => (Object.keys(o).length ? `{\n${Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${v}`).join(',\n')}\n  }` : '{}');
const arr = (a) => (a.length ? `[\n${a.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]` : '[]');
writeFileSync(P, `{\n  "gel": ${obj(known.gel)},\n  "taille": ${obj(known.taille)},\n  "propriete": ${obj(known.propriete)},\n  "socle": ${arr(known.socle)},\n  "nus": ${arr(known.nus)}${known.mortes ? `,\n  "mortes": ${arr(known.mortes)}` : ''}\n}\n`);
console.log(`${moved} écart(s) connu(s) suivent la découpe`);
