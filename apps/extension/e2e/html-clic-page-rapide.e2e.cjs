/**
 * Clic suivi d'une page qui se charge très vite (test instable de html.e2e, CI 51573585640). Le service notait
 * « une page suit peut-être » APRÈS avoir relu et réécrit la dernière page copiée. Si la page suivante se
 * chargeait avant la fin de ce travail et demandait si elle devait être copiée, la réponse était non : la page
 * n'était pas copiée, sans rien dire. Le test joue un service lent (retard réservé aux constructions de test).
 *  1. Clic sur un lien, page suivante chargée avant la fin de l'enregistrement du clic : elle est copiée.
 *  2. Le clic qui y mène est bien noté sur la page de départ (libellé du lien).
 * Le test sert lui-même son site (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
// Page de départ : un tableau ordinaire
const LIGNES = Array.from(
  { length: 300 },
  (_, i) => `<tr><td>Article ${i}</td><td>Référence ${i * 7919}</td><td>${'x'.repeat(40)}</td></tr>`,
).join('');
const LOURDE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>
<body><h1>Catalogue</h1><p><a id="suite" href="/fiche">Voir la fiche</a></p>
<div style="height:200px;overflow:auto"><table>${LIGNES}</table></div></body></html>`;
const LEGERE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche</title></head>
<body><h1>Fiche article</h1><p>Page légère.</p></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(req.url.startsWith('/fiche') ? LEGERE : LOURDE);
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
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
  await page.goto(`${SITE}/catalogue`);
  await page.locator('#suite').waitFor();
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
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Catalogue',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const attendre = async (n, ms) => {
    const fin2 = Date.now() + ms;
    while (Date.now() < fin2 && ((await status()).steps ?? 0) < n)
      await new Promise((r) => setTimeout(r, 200));
    return (await status()).steps ?? 0;
  };
  const t0 = Date.now();
  ok((await attendre(1, 120000)) >= 1, `la page de départ est copiée (${Date.now() - t0} ms)`);
  await page.waitForTimeout(1500);
  // Service lent : l'enregistrement du clic prend 1,5 s, la page suivante arrive avant qu'il soit fini
  await popup.evaluate(() => chrome.storage.session.set({ 'fd.e2e.clickDelay': 1500 }));
  await page.click('#suite');
  await page.waitForURL(/fiche/);
  const pages2 = await attendre(2, 15000);
  ok(pages2 === 2, `la page ouverte par le clic est copiée, même chargée très vite (${pages2} page(s))`);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send', { timeout: 30000 });
  const clics = await review.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () =>
            res(
              g.result
                .sort((a, b) => a.order - b.order)
                .map((p) => ({ titre: p.title, clic: p.clickLabel ?? null })),
            );
        };
      }),
  );
  await ctx.close();
  ok(clics[0]?.clic === 'Voir la fiche', `le clic est noté sur la page de départ (${JSON.stringify(clics)})`);
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
