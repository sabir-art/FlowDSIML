/**
 * Lot 14 (vrais sites) : sur une page dont le chargement finit longtemps après son affichage (image lente,
 * publicités), la barre revient dès que la page est lisible, et un clic fait à ce moment-là est capturé.
 * Avant, la barre n'était reposée qu'à la fin du chargement : la page restait sans barre et les clics
 * étaient perdus sans rien dire.
 *  1. Captures d'écran : après un clic sur un lien, la barre est là alors que la page charge encore ;
 *     un clic sur un bouton est capturé pendant ce temps ; aucune fausse alerte « étape non capturée ».
 *  2. Vidéo : même retour de la barre, et le clic est repéré.
 *  3. La barre n'est jamais posée deux fois (une seule barre à la fin du chargement).
 * Le test sert lui-même sa page lente (port libre choisi au lancement) : elle attend 6 s une image avant de finir son chargement.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
let LENT = '';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
/** Site fictif : une page de départ rapide, et une page dont le chargement finit 6 s après l'affichage. */
const site = require('http').createServer((req, res) => {
  if (req.url === '/lent.png')
    return void setTimeout(() => {
      res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
      res.end(PNG);
    }, 6000);
  res.writeHead(200, { 'content-type': 'text/html' });
  const lente = req.url.startsWith('/lente');
  res.end(
    `<html><head><meta charset="utf-8"><title>${lente ? 'Page lente' : 'Départ'}</title></head>` +
      '<body style="font-family:sans-serif;padding:24px">' +
      (lente
        ? '<h1>Page lente</h1><button id="go" style="font-size:18px;padding:10px">Valider</button>' +
          '<p><img src="/lent.png" alt="" width="1" height="1"></p>'
        : '<h1>Départ</h1><a id="suite" href="/lente" style="font-size:18px">Page suivante</a>') +
      '</body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
};

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  await new Promise((r) => site.listen(0, r));
  LENT = `http://localhost:${site.address().port}`;
  for (const mode of ['clicks', 'video']) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    await page.goto(`${LENT}/depart`);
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
    const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, LENT);
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Page lente',
          tabId: a.tabId,
          ...(a.mode === 'video' ? { mode: 'video', streamId: 'fd-e2e-faux-flux' } : {}),
        }),
      { WS, tabId, mode },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
    if (mode === 'video')
      await until(async () => (await status()).recording && !(await status()).countdown, 8000);
    await page.waitForTimeout(800);
    const bars = () =>
      page
        .evaluate(() => ({
          n: [...document.querySelectorAll('[data-fd-ui]')].filter((h) => h.shadowRoot?.querySelector('.bar'))
            .length,
          ready: document.readyState,
          path: location.pathname,
        }))
        .catch(() => ({ n: 0, ready: '?', path: '?' }));
    const before = (await status()).steps;
    // Appui normal sur le lien (120 ms) : la page lente s'affiche, son chargement dure encore 6 s
    await page.locator('a[href="/lente"]').click({ delay: 120, noWaitAfter: true });
    const t0 = Date.now();
    await until(async () => (await bars()).path === '/lente', 5000);
    const back = await until(async () => (await bars()).n === 1, 3500);
    const seen = await bars();
    const waited = Date.now() - t0;
    ok(
      back && seen.path === '/lente' && seen.ready !== 'complete' && waited < 4000,
      `${mode} · page lente : la barre est revenue pendant le chargement (${waited} ms, page « ${seen.ready} »)`,
    );
    // Clic pendant que la page charge encore
    const n1 = (await status()).steps;
    await page.waitForTimeout(450);
    await page.locator('#go').click({ delay: 120 });
    const counted = await until(async () => (await status()).steps > n1, 4000);
    const during = await bars();
    ok(
      counted && during.ready !== 'complete',
      `${mode} · page lente : le clic fait pendant le chargement est ${mode === 'video' ? 'repéré' : 'capturé'} (${n1} → ${(await status()).steps}, page « ${during.ready} », au départ ${before})`,
    );
    // Fin du chargement : une seule barre, pas de fausse alerte
    await page.waitForLoadState('load', { timeout: 15000 });
    await page.waitForTimeout(1800);
    const end = await bars();
    const alert = await page.evaluate(() =>
      [...document.querySelectorAll('[data-fd-ui]')].some((h) =>
        /n’a pas été capturée/.test(h.shadowRoot?.textContent ?? ''),
      ),
    );
    const st = await status();
    ok(
      end.n === 1 && end.ready === 'complete' && !alert && !st.missed,
      `${mode} · fin du chargement : une seule barre, aucune alerte « étape non capturée » (${JSON.stringify({ ...end, alert, missed: st.missed ?? null })})`,
    );
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
    await ctx.close();
  }
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
