/**
 * L23 (docs/tech/vivant-scripts-et-cadres.md §3.1) : les scripts classiques chargés à la demande sont gardés
 * dans l'enregistrement vivant (`chunks: [{ url, code }]`), pour que le lecteur les serve quand la page les
 * redemande. Site fictif servi par le test : une application dont le script du document en charge 300 autres
 * (plus que les 250 entrées que le navigateur garde par défaut), en lit un par XHR, et appelle un JSONP.
 * Attendu, dans ce qui est ENVOYÉ :
 *  1. les 300 scripts à la demande y sont, adresse telle que demandée (paramètre anti-cache compris), code brut ;
 *  2. le script lu par XHR y est aussi, et pas en double dans les réponses ;
 *  3. ni le script du document (déjà dans `scripts`), ni le JSONP (des données, pas du code) ;
 *  4. réglage éteint (le paquet tant que le lecteur n'est pas en ligne) : aucun champ `chunks`, rien ne change.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1). Le réglage est allumé par l'essai (`fd.e2e.liveChunks`).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
const N = 300;
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
const js = (res, code) => {
  res.writeHead(200, { 'content-type': 'application/javascript' });
  res.end(code);
};
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/app.js')
    return js(
      res,
      `window.__mods = 0;
       var x = new XMLHttpRequest(); x.open('GET', '/lazy.js', false); x.send(); (0, eval)(x.responseText);
       for (var i = 0; i < ${N}; i++) {
         var s = document.createElement('script'); s.src = '/m/' + i + '.js?r=7'; s.async = false;
         s.onload = function () { this.remove(); };
         document.head.appendChild(s);
       }
       var j = document.createElement('script'); j.src = '/data?callback=recu'; document.head.appendChild(j);
       window.recu = function (d) { window.__jsonp = d.nom; };`,
    );
  if (u.pathname === '/lazy.js') return js(res, 'window.__lazy = "lu par XHR";');
  if (u.pathname.startsWith('/m/'))
    return js(
      res,
      `window.__mods++; if (window.__mods === ${N}) document.getElementById('etat').textContent = 'prêt ' + window.__mods;`,
    );
  if (u.pathname === '/data') return js(res, 'recu({"nom":"Camille Durand"});');
  res.writeHead(200, { 'content-type': 'text/html' });
  if (u.pathname === '/app')
    return res.end(
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Application</title></head>' +
        '<body style="font-family:sans-serif;padding:24px"><h1>Application</h1><p id="etat">Chargement…</p>' +
        '<script src="/app.js"></script></body></html>',
    );
  res.end(
    '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Accueil</title></head>' +
      '<body style="font-family:sans-serif;padding:24px"><h1>Accueil</h1><p><a id="ouvrir" href="/app" style="font-size:20px">Ouvrir l’application</a></p></body></html>',
  );
});
const journal = async () => (await fetch('http://localhost:54400/__log')).json();

/** Une capture HTML : accueil, clic vers l'application, envoi. Rend l'enregistrement vivant de l'application. */
async function capturer(chunks) {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`);
  const debut = (await journal()).length;
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      if (a.chunks) await chrome.storage.session.set({ 'fd.e2e.liveChunks': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Application',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId, chunks },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const attendre = async (n) => {
    const fin = Date.now() + 30000;
    while (Date.now() < fin && ((await status()).steps ?? 0) < n)
      await new Promise((r) => setTimeout(r, 200));
    return (await status()).steps ?? 0;
  };
  await attendre(1);
  await page.click('#ouvrir');
  await page.getByText(`prêt ${N}`).waitFor({ timeout: 30000 });
  const pages = await attendre(2);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.click('#send');
  const limite = Date.now() + 40000;
  let vivant = null;
  while (Date.now() < limite && !vivant) {
    vivant =
      (await journal())
        .slice(debut)
        .filter((l) => l.u.startsWith('/functions/v1/html-ingest') && l.live)
        .map((l) => l.live)
        .find((l) => String(l.url).endsWith('/app')) ?? null;
    if (!vivant) await new Promise((r) => setTimeout(r, 300));
  }
  await ctx.close();
  return { pages, vivant };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });

  // ===== Réglage allumé =====
  const a = await capturer(true);
  const live = a.vivant ?? {};
  const chunks = Array.isArray(live.chunks) ? live.chunks : [];
  ok(
    a.pages >= 2 && !!a.vivant,
    `les deux pages sont copiées, l’application part avec son enregistrement vivant (${a.pages} pages)`,
  );
  const mods = chunks.filter((c) => /\/m\/\d+\.js\?r=7$/.test(c.url));
  ok(
    mods.length === N && mods.every((c) => c.code.includes('window.__mods++')),
    `les ${N} scripts chargés à la demande sont gardés, adresse avec son paramètre et code brut (${mods.length} sur ${N}, ${chunks.length} en tout)`,
  );
  const lazy = chunks.filter((c) => c.url === `${SITE}/lazy.js`);
  const reponses = (live.responses ?? []).map((r) => r.url);
  ok(
    lazy.length === 1 &&
      lazy[0].code === 'window.__lazy = "lu par XHR";' &&
      !reponses.includes(`${SITE}/lazy.js`),
    `le script lu par XHR est gardé une fois, et pas en double dans les réponses (${lazy.length} dans chunks, ${reponses.filter((u) => u.endsWith('/lazy.js')).length} dans responses)`,
  );
  const sources = (live.scripts ?? []).map((s) => s.source);
  ok(
    sources.includes(`${SITE}/app.js`) && !chunks.some((c) => c.url === `${SITE}/app.js`),
    'le script du document reste dans « scripts », pas en double dans « chunks »',
  );
  const tout = JSON.stringify(live);
  ok(
    !chunks.some((c) => /callback=/.test(c.url)) && !tout.includes('Camille Durand'),
    'le JSONP n’est pas gardé comme du code : ni son adresse ni ses données ne partent',
  );

  // ===== Réglage éteint : comme avant =====
  const b = await capturer(false);
  ok(
    !!b.vivant &&
      !('chunks' in b.vivant) &&
      (b.vivant.scripts ?? []).some((s) => s.source === `${SITE}/app.js`),
    `réglage éteint : aucun champ « chunks », l’enregistrement est celui d’avant (${b.vivant ? Object.keys(b.vivant).sort().join(', ') : 'rien'})`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
