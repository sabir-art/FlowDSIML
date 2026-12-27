/**
 * Défilement de la page entière (0.4.31, essai du 27/12 sur de vraies applications) : une page copiée alors qu'elle
 * était défilée s'ouvrait en haut dans la démo. La hauteur de défilement au moment de la copie est maintenant
 * écrite dans l'étape, `html_meta.scroll = { x, y }` (entiers, pixels CSS), pour que le lecteur la repose.
 *  1. page copiée en haut : pas de `scroll` dans l'étape ;
 *  2. nouvel écran copié après un défilement : `scroll.y` vaut la hauteur lue dans la page, `x` vaut 0.
 * Le test sert lui-même son site. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Guide</title>
<style>body{font:16px sans-serif;margin:0;padding:16px}.haut{height:1800px}.bas{height:1600px}</style></head>
<body><main><h1 id="titre">Guide de démarrage</h1><p>ExempleCRM, logiciel fictif.</p><div class="haut"></div>
<button id="suite" type="button">Chapitre suivant</button><div id="corps" class="bas"></div></main>
<script>
  // Application à page unique : le bouton change d'écran sans recharger ni remonter en haut
  document.getElementById('suite').addEventListener('click', function () {
    history.pushState({}, '', '/chapitre-2');
    document.title = 'Chapitre 2';
    document.getElementById('titre').textContent = 'Chapitre 2';
    document.getElementById('corps').innerHTML = '<h2>Réglages du compte</h2><p>Texte du deuxième chapitre.</p>';
  });
</script></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(PAGE);
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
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
  await page.goto(`${SITE}/guide`);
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
  const tabId = await popup.evaluate(
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
    page.url(),
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Défilement',
        tabId: a.tabId,
        mode: 'html',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  const etapes = async () =>
    (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' })))?.steps ?? 0;
  const attendre = async (n, ms = 15000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if ((await etapes()) >= n) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  };
  ok(await attendre(1), 'page copiée en haut');
  await page.waitForTimeout(900);
  await page.click('#suite', { delay: 100 });
  ok(await attendre(2), 'nouvel écran copié, la page défilée');
  const hauteur = await page.evaluate(() => Math.round(window.scrollY));
  const debut = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.waitForTimeout(800);
  await review.click('#send');
  const fin = Date.now() + 40000;
  let etapes2 = [];
  while (Date.now() < fin) {
    const log = (await (await fetch('http://localhost:54400/__log')).json()).slice(debut);
    etapes2 = log
      .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps') && l.body)
      .flatMap((l) => {
        const b = JSON.parse(l.body);
        return Array.isArray(b) ? b : [b];
      });
    if (etapes2.length >= 2) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const metas = etapes2.map((e) => e.html_meta ?? {});
  ok(etapes2.length === 2, `deux étapes envoyées (${etapes2.length})`);
  ok(
    metas[0] && !('scroll' in metas[0]),
    `page copiée en haut : pas de hauteur de défilement dans l’étape (${JSON.stringify(metas[0]?.scroll ?? null)})`,
  );
  ok(
    hauteur > 500 && metas[1]?.scroll?.y === hauteur && metas[1]?.scroll?.x === 0,
    `écran copié défilé : l’étape porte la hauteur lue dans la page (${JSON.stringify(metas[1]?.scroll ?? null)}, page à ${hauteur})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
