/**
 * Lot 14 (vrais sites) : la page change PENDANT que Chrome prend l'image d'une étape (clic sur un lien d'une
 * page longue). Chrome ne répond alors jamais à la capture en cours. Avant, toutes les captures suivantes
 * attendaient derrière elle : sur la page d'arrivée, la barre disparaissait au premier clic et plus aucune
 * étape n'était capturée, sans un mot. Constaté sur un vrai site de documentation.
 *  1. Après le lien, un clic sur la page d'arrivée : la barre revient toujours (jamais masquée pour de bon).
 *  2. La capture reprend : un clic suivant est capturé.
 *  3. Rien ne se perd en silence : chaque clic est soit capturé, soit annoncé « n'a pas été capturée ».
 * Le test sert lui-même deux pages longues (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build WXT_E2E=1
 * WXT_DEBUGGER=1 : la capture de la page entière est ce qui reste sans réponse).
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
const blocs = Array.from(
  { length: 400 },
  (_, i) =>
    `<p style="margin:0 0 12px;padding:14px;background:hsl(${(i * 37) % 360} 70% 90%);background-image:linear-gradient(90deg,#fff8,#0001)">Paragraphe ${i + 1} : texte d’une longue page de documentation.</p>`,
).join('');
const site = require('http').createServer((req, res) => {
  const b = req.url.startsWith('/suite');
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    `<html><head><meta charset="utf-8"><title>${b ? 'Suite' : 'Guide'}</title></head><body style="font-family:sans-serif;padding:24px">` +
      `<h1>${b ? 'Suite du guide' : 'Guide'}</h1>` +
      (b
        ? '<button id="go" style="font-size:18px;padding:10px">Valider</button> <button id="autre" style="font-size:18px;padding:10px">Continuer</button>'
        : '<a id="lien" href="/suite" style="font-size:18px">Page suivante</a>') +
      blocs +
      '</body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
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
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Page quittée',
        tabId: a.tabId,
      }),
    { WS, tabId },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  const bar = () =>
    page
      .evaluate(() => {
        const hs = [...document.querySelectorAll('[data-fd-ui]')];
        const h = hs.find((x) => x.shadowRoot?.querySelector('.bar'));
        return {
          path: location.pathname,
          shown: !!h && h.style.visibility !== 'hidden',
          alert: hs.some((x) => /n’a pas été capturée/.test(x.shadowRoot?.textContent ?? '')),
        };
      })
      .catch(() => ({ path: '?', shown: false, alert: false }));
  // Appui normal (120 ms) sur le lien : la capture de la page entière commence, puis la page change
  await page.locator('#lien').click({ delay: 120, noWaitAfter: true });
  const arrived = await until(async () => (await bar()).path === '/suite', 8000);
  if (!arrived) {
    const st = await status();
    console.log(
      `# diagnostic : ${page.url()} · ${JSON.stringify(await bar())} · étapes ${st.steps} · manquée ${!!st.missed} · ${st.lastError}`,
    );
  }
  ok(arrived, 'le clic sur le lien est suivi : la page d’arrivée s’affiche');
  await until(async () => (await bar()).shown, 8000);
  await page.waitForTimeout(600);
  const afterLink = (await status()).steps;
  // Premier clic sur la page d'arrivée
  await page.locator('#go').click({ delay: 120 });
  const settled = await until(async () => {
    const b = await bar();
    return b.shown && ((await status()).steps > afterLink || b.alert);
  }, 16000);
  const b1 = await bar();
  const s1 = (await status()).steps;
  ok(
    settled && b1.shown,
    `page quittée pendant la capture : au clic suivant, la barre revient (${JSON.stringify(b1)}, étapes ${afterLink} → ${s1})`,
  );
  ok(
    s1 > afterLink || b1.alert,
    `rien en silence : le clic est capturé, ou annoncé « n’a pas été capturée » (étapes ${afterLink} → ${s1}, alerte ${b1.alert})`,
  );
  // La capture a repris : un autre clic est capturé
  await page.waitForTimeout(700);
  await page.locator('#autre').click({ delay: 120 });
  const again = await until(async () => (await status()).steps > s1, 12000);
  const b2 = await bar();
  ok(
    again && b2.shown,
    `la capture reprend : le clic suivant est capturé (étapes ${s1} → ${(await status()).steps}), barre visible`,
  );
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
