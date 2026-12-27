/**
 * Grand tableau (lot 19) : pour chaque cellule, la détection des données personnelles relisait toutes les
 * lignes du tableau pour retrouver l'en-tête de colonne. La copie HTML d'un tableau de 2 000 lignes prenait
 * 25 s, celle de 4 000 lignes près d'une minute, barre bloquée sur « Capture de la page… ».
 *  1. Un tableau de 3 000 lignes sans ligne d'en-tête (le cas le plus lent) est copié en moins de 10 s.
 *  2. L'en-tête de colonne sert toujours (tableau sans thead, première ligne faite de th) : un nom d'un
 *     seul mot sous « Nom » est remplacé dans la copie.
 *  3. Une adresse e-mail du tableau est remplacée aussi.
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
const NOMS = ['Durand', 'Lefebvre', 'Moreau'];
// Grand tableau SANS ligne d'en-tête : le cas le plus lent (toutes les lignes relues pour chaque cellule)
const LIGNES = Array.from(
  { length: 3000 },
  (_, i) => `<tr><td>Article ${i}</td><td>Référence ${i * 7919}</td><td>En stock</td></tr>`,
).join('');
// Petit tableau AVEC une ligne d'en-tête faite de th, sans thead : l'en-tête de colonne doit toujours servir
const CLIENTS = NOMS.map(
  (n, i) => `<tr><td>${n}</td><td>${i === 0 ? 'camille.martin@acme.example' : 'À rappeler'}</td></tr>`,
).join('');
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Clients</title></head>
<body><h1>Clients</h1><a id="suite" href="#">Exporter</a>
<table id="clients"><tr><th>Nom</th><th>Contact</th></tr>${CLIENTS}</table>
<table id="stock">${LIGNES}</table></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE);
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
  await page.goto(`${SITE}/clients`);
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
        title: 'Clients',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const t0 = Date.now();
  const fin = t0 + 60000;
  while (Date.now() < fin && ((await status()).steps ?? 0) < 1) await new Promise((r) => setTimeout(r, 100));
  const ms = Date.now() - t0;
  ok((await status()).steps >= 1 && ms < 10000, `tableau de 3 000 lignes copié en moins de 10 s (${ms} ms)`);
  await page.waitForTimeout(1000);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send', { timeout: 30000 });
  const html = await review.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () => res(g.result[0]?.html ?? '');
        };
      }),
  );
  await ctx.close();
  const restes = NOMS.filter((n) => html.includes(`>${n}<`));
  ok(
    html.includes('Référence 7919') && restes.length === 0,
    `en-tête de colonne « Nom » : les noms d’un seul mot sont remplacés dans la copie (restent : ${restes.join(', ') || 'aucun'})`,
  );
  ok(!html.includes('camille.martin@acme.example'), 'l’adresse e-mail du tableau est remplacée');
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
