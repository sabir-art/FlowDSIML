// Oracle dynamique : sur tous les écrans de l'instantané, classes vues sur un même élément (co) et
// préfixes vus sur une même lignée ancêtre → descendant (lin). Lancer depuis apps/web.
const { chromium } = require('/home/user/FlowDSIML/apps/web/node_modules/playwright');
const { APP_PAGES, appPage } = require('/home/user/FlowDSIML/apps/web/e2e/a11y.e2e.cjs');
const fs = require('fs');
const DEMO = '0b5c1f0e-0000-4000-8000-000000000001';
function grab() {
  const pref = (c) => c.split(/[-_]/)[0];
  const co = new Set(), lin = new Set();
  const cl = (el) => (typeof el.className === 'string' ? el.className : el.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean);
  const walk = (el, anc) => {
    const c = cl(el);
    for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) co.add(c[i] < c[j] ? `${c[i]} ${c[j]}` : `${c[j]} ${c[i]}`);
    const mine = new Set(c.map(pref));
    for (const a of anc) for (const m of mine) if (a !== m) lin.add(a < m ? `${a} ${m}` : `${m} ${a}`);
    const next = new Set([...anc, ...mine]);
    for (const k of el.children) walk(k, next);
  };
  walk(document.documentElement, new Set());
  return { co: [...co], lin: [...lin] };
}
(async () => {
  const b = await chromium.launch();
  const co = new Set(), lin = new Set();
  const take = async (p) => { const r = await p.evaluate(grab); r.co.forEach((x) => co.add(x)); r.lin.forEach((x) => lin.add(x)); return []; };
  const jobs = [];
  for (const width of [1440, 390]) for (const s of APP_PAGES) { if (width === 390 && ((s.open && /\/demos\/[^/]+\/(edit|distribute)\b/.test(s.route)) || s.viewport || s.name === 'Démos · accès au dossier')) continue; jobs.push({ ...s, viewport: width === 390 ? { width: 390, height: 844 } : s.viewport }); }
  jobs.push({ name: 'outils', route: `/#/demos/${DEMO}/edit`, tools: true });
  const run = async (s) => { try { await appPage(b, s, 'light', async (p) => {
    if (!s.tools) return take(p);
    const tools = await p.$$eval('.ed-rail button[data-tool]', (bs) => bs.filter((x) => !x.disabled && x.getAttribute('aria-disabled') !== 'true').map((x) => x.dataset.tool));
    for (const t of tools) { await p.click(`.ed-rail button[data-tool="${t}"]`); await p.waitForTimeout(400); await take(p); await p.keyboard.press('Escape'); await p.waitForTimeout(200); }
    const toggle = p.locator('.cm-dock__toggle'); if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click(); await p.locator('.cm-dock .cm').waitFor(); await p.waitForTimeout(300); return take(p);
  }); } catch (e) { console.log('échec', s.name, e.message.split('\n')[0]); } };
  const q = [...jobs]; await Promise.all(Array.from({ length: 4 }, async () => { for (let s = q.shift(); s; s = q.shift()) await run(s); }));
  await b.close();
  fs.writeFileSync(__dirname + '/oracle-dom.json', JSON.stringify({ co: [...co], lin: [...lin] }));
  console.log(`${jobs.length} écrans, ${co.size} paires « même élément », ${lin.size} paires de préfixes « même lignée »`);
})();
