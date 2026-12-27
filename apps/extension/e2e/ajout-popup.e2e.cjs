/**
 * « Ajouter à une démo » depuis le popup, captures d'écran (r109, constat 8 ; réponse de la lead UX) : l'écran
 * de vérification rappelle la démo visée. Contre le faux Supabase.
 *  - sous le titre : « Destination : ajout à « Créer une facture », à la fin » ;
 *  - bouton principal : « Masquer et ajouter 1 étape », puis « … 2 étapes » ;
 *  - le titre de l'écran ne change pas ;
 *  - une nouvelle démo garde « Masquer et envoyer n captures » et son sous-titre habituel.
 * En HTML, vers une démo guidée : « Vérifier les étapes », même ligne de destination, « Ajouter n étapes », et
 * le mot « Sandbox » n'apparaît pas (il reste réservé à l'ajout à un Sandbox, contrôlé par external.e2e).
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
const SHOTS = process.env.SHOTS_DIR;
const WS = '11111111-1111-1111-1111-111111111111';
const DEMO = { id: '55555555-5555-4555-8555-555555555555', title: 'Créer une facture' };

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  // Même ajout en HTML, vers une démo guidée (décision UX du 19/12) : le mot « Sandbox » n'apparaît nulle part
  {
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
    await page.goto('http://localhost:54400/page');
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
      async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
    );
    await popup.evaluate(
      async (a) => {
        await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
        return chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Page test',
          tabId: a.tabId,
          mode: 'html',
          appendDemo: a.DEMO,
        });
      },
      { WS, tabId, DEMO },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]');
    await page.waitForTimeout(5000);
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.waitForSelector('#send:not([disabled])');
    const seen = {
      h1: (await review.locator('#h1').innerText()).trim(),
      line: (await review.locator('#kline').innerText()).replace(/\s+/g, ' ').trim(),
      send: (await review.locator('#send').innerText()).replace(/\s+/g, ' ').trim(),
      all: (await review.locator('body').innerText()).replace(/\s+/g, ' '),
      // Recette UX : plus de libellé « Type » au-dessus de la ligne ; icône « code » d'une démo HTML guidée
      type: await review.locator('#vk').isVisible(),
      icon: await review.locator('#kline svg').innerHTML(),
    };
    if (SHOTS) await review.screenshot({ path: `${SHOTS}/ajout-popup-verification-html.png` });
    ok(
      seen.h1 === 'Vérifier les étapes' &&
        seen.line === 'Destination : ajout à « Créer une facture », à la fin' &&
        seen.send === 'Ajouter 1 étape' &&
        !seen.type &&
        seen.icon.includes('m16 18 6-6-6-6') &&
        !/Sandbox/.test(seen.h1 + seen.line + seen.send),
      `ajout à une démo HTML guidée · vérification : « Vérifier les étapes », destination, « Ajouter 1 étape », sans le mot « Sandbox », sans libellé « Type », icône « code » (${JSON.stringify({ h1: seen.h1, line: seen.line, send: seen.send, type: seen.type })})`,
    );
    await ctx.close();
  }

  for (const c of [
    { key: 'ajout à une démo', clicks: 1, appendDemo: DEMO },
    { key: 'ajout à une démo, 2 captures', clicks: 2, appendDemo: DEMO },
    { key: 'nouvelle démo', clicks: 1, appendDemo: null },
  ]) {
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
    await page.goto('http://localhost:54400/page');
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
      async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
    );
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Page test',
          tabId: a.tabId,
          appendDemo: a.appendDemo,
        }),
      { WS, tabId, appendDemo: c.appendDemo },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]');
    await page.waitForTimeout(800);
    await page.click('#go');
    await page.waitForTimeout(2500);
    if (c.clicks === 2) {
      await page.click('h1');
      await page.waitForTimeout(2500);
    }
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.waitForSelector('#state.is-done');
    const seen = {
      title: (await review.locator('#title').innerText()).trim(),
      subtitle: (await review.locator('#subtitle').innerText()).replace(/\s+/g, ' ').trim(),
      send: (await review.locator('#send').innerText()).replace(/\s+/g, ' ').trim(),
    };
    if (SHOTS && c.clicks === 1 && c.appendDemo)
      await review.screenshot({ path: `${SHOTS}/ajout-popup-verification.png` });
    const n = c.clicks;
    ok(
      seen.title === 'Vérifier les données avant l’envoi' &&
        (c.appendDemo
          ? seen.subtitle === 'Destination : ajout à « Créer une facture », à la fin' &&
            seen.send === `Masquer et ajouter ${n} étape${n > 1 ? 's' : ''}`
          : /Page test · 1 capture/.test(seen.subtitle) && seen.send === 'Masquer et envoyer 1 capture'),
      `${c.key} · vérification : titre inchangé, ${c.appendDemo ? 'destination rappelée, « Masquer et ajouter »' : 'sous-titre et bouton habituels'} (${JSON.stringify(seen)})`,
    );
    await ctx.close();
  }
})();
