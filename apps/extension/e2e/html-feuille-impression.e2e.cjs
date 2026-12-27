/**
 * Lot 16 (vrais sites, D17) : feuille de style réservée à l'impression. La copie HTML range toutes les
 * feuilles du site dans une seule ; la feuille d'impression y perdait sa condition et s'appliquait à
 * l'écran : sur une carte OpenStreetMap, l'en-tête, les boutons et le panneau de gauche étaient masqués
 * dans la copie.
 *  1. Ce que la feuille d'impression masque (lien media="print", balise style media="print", @import … print)
 *     reste affiché dans la copie.
 *  2. Les règles d'écran s'appliquent toujours.
 *  3. La feuille d'impression n'est pas perdue : elle garde sa condition « print ».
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
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Carte des agences</title>
<link rel="stylesheet" href="/ecran.css">
<link rel="stylesheet" media="print" href="/impression.css">
<style media="print">#pied{display:none}</style>
<style>@import url("/import-impression.css") print;</style></head>
<body><nav id="menu">Accueil · Agences · Contact</nav><h1>Carte des agences</h1>
<p id="outils"><button>Zoom avant</button> <button>Couches</button></p>
<aside id="volet">Bienvenue sur la carte</aside><p id="pied">Mentions légales</p></body></html>`;
const CSS = {
  '/ecran.css': 'h1{color:rgb(0, 100, 0)} #menu{padding:8px;background:#eef}',
  '/impression.css': '#menu, #outils{display:none} h1{color:rgb(0, 0, 0)}',
  '/import-impression.css': '#volet{display:none}',
};
const site = require('http').createServer((req, res) => {
  const css = CSS[req.url.split('?')[0]];
  res.writeHead(200, { 'content-type': css ? 'text/css' : 'text/html' });
  res.end(css ?? PAGE);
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
  await page.goto(`${SITE}/carte`);
  await page.locator('#outils').waitFor();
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
        title: 'Carte',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const fin = Date.now() + 15000;
  while (Date.now() < fin && ((await status()).steps ?? 0) < 1) await new Promise((r) => setTimeout(r, 200));
  ok((await status()).steps >= 1, 'la page est copiée');
  await page.waitForTimeout(1500);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send', { timeout: 15000 });
  const pages = await review.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () => res(g.result.sort((a, b) => a.order - b.order).map((p) => p.html));
        };
      }),
  );
  const copie = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-copie-')), 'copie.html');
  fs.writeFileSync(copie, pages[0] ?? '');
  const relu = await ctx.newPage();
  await relu.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()));
  await relu.goto(`file://${copie}`);
  const vu = await relu.evaluate(() => {
    const d = (q) =>
      document.querySelector(q) ? getComputedStyle(document.querySelector(q)).display : 'absent';
    return {
      menu: d('#menu'),
      outils: d('#outils'),
      volet: d('#volet'),
      pied: d('#pied'),
      titre: getComputedStyle(document.querySelector('h1')).color,
      impression: /@media\s+print/.test(
        [...document.querySelectorAll('style')].map((s) => s.textContent).join(' '),
      ),
    };
  });
  await ctx.close();
  ok(
    vu.menu !== 'none' && vu.outils !== 'none' && vu.volet !== 'none' && vu.pied !== 'none',
    `ce que la feuille d’impression masque reste affiché dans la copie (${JSON.stringify(vu)})`,
  );
  ok(vu.titre === 'rgb(0, 100, 0)', `les règles d’écran s’appliquent toujours (titre ${vu.titre})`);
  ok(vu.impression, 'la feuille d’impression garde sa condition « print » dans la copie');
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
