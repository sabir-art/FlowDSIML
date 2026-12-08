// Vérifie chaque classe morte connue dans tout le code du dépôt (pas seulement les sources des applications) :
// mention en toutes lettres (même au milieu d'un mot), début suivi d'une partie calculée, mention dans un e2e.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseSelectors, analyse } from '/home/user/FlowDSIML/scripts/check-css-scope.mjs';
const R = '/home/user/FlowDSIML/'; const dead = JSON.parse(readFileSync(R + 'scripts/css-ecarts.json', 'utf8')).mortes;
const SKIP = new Set(['node_modules', 'dist', '.output', '.wxt', '.turbo', 'coverage', '.git', 'docs', 'chantier-css']);
const code = {}, tests = {}, cssDefs = {};
const walk = (d) => { for (const n of readdirSync(d)) { if (SKIP.has(n)) continue; const p = join(d, n); const st = statSync(p); if (st.isDirectory()) walk(p); else {
  const rel = p.slice(R.length);
  if (/\.css$/.test(n)) { if (/maquette(-peau)?\.css$|tokens\.css$/.test(n)) continue; for (const { selector } of parseSelectors(readFileSync(p, 'utf8'))) { const c = analyse(selector).defines; if (c) (cssDefs[c] ??= new Set()).add(rel); } continue; }
  if (!/\.(tsx?|jsx?|cjs|mjs|html|json|sql|svg|toml|ya?ml)$/.test(n) || st.size > 3e6 || /pnpm-lock|css-ecarts|css-familles/.test(n)) continue;
  const isTest = /(^|\/)e2e\/|\.test\.|supabase\/tests\//.test(rel);
  (isTest ? tests : code)[rel] = readFileSync(p, 'utf8'); } } };
for (const d of ['apps', 'packages', 'supabase', 'scripts']) walk(R + d);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const out = [];
for (const c of dead) {
  const why = [];
  const lit = Object.entries(code).filter(([, t]) => t.includes(c)).map(([f]) => f);
  if (lit.length) why.push(`citée dans ${lit.slice(0, 3).join(', ')}`);
  // débuts aux séparateurs : « sh- », « md-tile », … suivis d'une partie calculée
  const starts = []; for (let i = 2; i < c.length; i++) if (/[-_]/.test(c[i - 1]) || /[-_]/.test(c[i])) starts.push(c.slice(0, i));
  for (const s of [...new Set(starts)]) { const re = new RegExp(`(^|[^\\w-])${esc(s)}(\\$\\{|['"\`]\\s*\\+)`); const f = Object.entries(code).find(([, t]) => re.test(t)); if (f) { why.push(`début « ${s} » calculé dans ${f[0]}`); break; } }
  const tst = Object.entries(tests).filter(([, t]) => new RegExp(`(^|[^\\w-])${esc(c)}([^\\w-]|$)`).test(t)).map(([f]) => f);
  if (tst.length) why.push(`attendue par un test : ${tst.slice(0, 2).join(', ')}`);
  const files = [...(cssDefs[c] ?? [])];
  if (files.some((f) => f.startsWith('apps/extension/'))) why.push('feuille de l\'extension (hors de ce lot)');
  out.push({ c, files, why });
}
writeFileSync(new URL('./mortes-verif.json', import.meta.url), JSON.stringify(out, null, 1));
const sure = out.filter((x) => !x.why.length);
console.log(`${dead.length} classes ; sûres : ${sure.length} ; en doute : ${out.length - sure.length}`);
for (const x of out.filter((x) => x.why.length)) console.log(`  ${x.c} : ${x.why.join(' ; ')}`.slice(0, 210));
const byFile = {}; for (const x of sure) for (const f of x.files) (byFile[f] ??= []).push(x.c);
console.log(Object.entries(byFile).map(([f, cs]) => `${f.replace('apps/web/src/', '')}:${cs.length}`).join('  '));
