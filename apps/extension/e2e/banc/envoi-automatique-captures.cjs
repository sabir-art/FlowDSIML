/**
 * Banc de recette UX (A4) : l'écran « Vérifier les données avant l'envoi » pendant un envoi automatique (aucune
 * donnée repérée, L60 §3), en clair et en sombre. L'envoi est ralenti pour laisser le temps de la photo.
 * Hors CI : ce sont des images à regarder. Les textes sont contrôlés par e2e/capture.e2e.cjs.
 * Usage : node e2e/banc/envoi-automatique-captures.cjs DOSSIER   (build WXT_E2E=1, faux Supabase lancé ; le dossier
 * reste hors du dépôt).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const OUT = process.argv[2];
if (!OUT) throw new Error('Usage : node e2e/banc/envoi-automatique-captures.cjs DOSSIER');
fs.mkdirSync(OUT, { recursive: true });
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head><body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1><button id="a">Trier</button> <button id="b">Filtrer</button> <button id="c">Exporter</button></body></html>',
  );
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  for (const theme of ['light', 'dark']) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-shots-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      colorScheme: theme,
      viewport: { width: 1280, height: 800 },
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    // Chaque étape met 2 s à partir : l'écran reste en cours d'envoi le temps de la photo
    await ctx.route('**/rest/v1/steps**', async (route) => {
      await pause(2000);
      return route.fallback();
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const tab = await ctx.newPage();
    await tab.goto(SITE);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
    await popup.evaluate((t) => chrome.storage.local.set({ 'fd.appearance': t }), theme);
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
      (id) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: '11111111-1111-1111-1111-111111111111',
          title: 'Catalogue',
          tabId: id,
        }),
      tabId,
    );
    await tab.bringToFront();
    await tab.waitForSelector('[data-fd-ui]');
    await pause(800);
    for (const b of ['#a', '#b', '#c']) {
      await tab.click(b, { delay: 100 });
      await pause(1500);
    }
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.setViewportSize({ width: 1440, height: 900 });
    await review.waitForFunction(() =>
      /^Envoi/.test(document.querySelector('#send')?.textContent.trim() ?? ''),
    );
    await pause(600);
    await review.screenshot({ path: `${OUT}/${theme}-envoi-automatique.png` });
    await ctx.close();
  }
  site.close();
  console.log('captures :', fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
