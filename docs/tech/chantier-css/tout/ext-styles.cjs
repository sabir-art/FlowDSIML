// Styles calculés de tous les éléments des pages construites de l'extension (HTML statique, thèmes clair et sombre)
const { chromium } = require('/home/user/FlowDSIML/apps/web/node_modules/playwright'); const fs = require('fs'); const http = require('http'); const path = require('path');
const ROOT = process.argv[2]; const OUT = process.argv[3];
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': f.endsWith('.css') ? 'text/css' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); r.end(d); }); });
srv.listen(0, async () => { const port = srv.address().port; const b = await chromium.launch(); const res = {};
  for (const page of ['popup.html', 'review.html', 'html-review.html']) for (const scheme of ['light', 'dark']) for (const w of [380, 1280]) {
    const ctx = await b.newContext({ colorScheme: scheme, viewport: { width: w, height: 800 }, javaScriptEnabled: false }); const p = await ctx.newPage();
    await p.goto(`http://localhost:${port}/${page}`); await p.waitForLoadState('networkidle');
    res[`${page} ${scheme} ${w}`] = await p.evaluate(() => [...document.querySelectorAll('*')].flatMap((el, i) => [null, '::before', '::after'].map((ps) => { const cs = getComputedStyle(el, ps); let s = ''; for (const k of cs) s += k + ':' + cs.getPropertyValue(k) + ';'; return i + (ps ?? '') + ' ' + el.tagName + '.' + el.className + ' § ' + s; })));
    // variante : tout afficher (attribut hidden retiré), pour couvrir les blocs masqués au départ
    res[`${page} ${scheme} ${w} tout`] = await p.evaluate(() => { for (const el of document.querySelectorAll('[hidden]')) el.removeAttribute('hidden'); return [...document.querySelectorAll('*')].map((el, i) => { const cs = getComputedStyle(el); let s = ''; for (const k of cs) s += k + ':' + cs.getPropertyValue(k) + ';'; return i + ' ' + el.tagName + '.' + el.className + ' § ' + s; }); });
    await ctx.close(); }
  await b.close(); srv.close(); fs.writeFileSync(OUT, JSON.stringify(res)); console.log(Object.entries(res).map(([k, v]) => `${k}:${v.length}`).join('  ')); });
