/**
 * Vérification HTML d'un ajout à une démo quand le serveur tarde (0.4.28). L'écran lit le nom et le type de la
 * démo visée avant d'écrire son titre (« Vérifier les étapes »), sa ligne de destination et son bouton
 * (« Ajouter 1 étape »). Le bouton d'envoi ne devient pas actif avant : la lecture de la limite d'étapes, faite
 * en parallèle, l'activait trop tôt, sur un écran encore à son titre et à son bouton généraux.
 * La lecture de la démo visée (demos?select=title,kind) est retardée de 2,5 s par le test.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1), puis node e2e/verification-html-serveur-lent.e2e.cjs.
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
const DEMO = { id: '55555555-5555-4555-8555-555555555555', title: 'Créer une facture' };

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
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
    // La lecture de la démo visée est retardée : l'écran attend sa réponse pour dire où vont les étapes
    let retardees = 0;
    await ctx.route('**/rest/v1/demos*', async (route) => {
      if (/select=title(%2C|,)kind/.test(route.request().url())) {
        retardees += 1;
        await new Promise((r) => setTimeout(r, 2500));
      }
      await route.continue();
    });
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    const lire = () =>
      review
        .evaluate(() => {
          const send = document.querySelector('#send');
          return {
            actif: !!send && !send.disabled && send.getAttribute('aria-disabled') !== 'true',
            h1: (document.querySelector('#h1')?.textContent ?? '').trim(),
            envoi: (send?.textContent ?? '').replace(/\s+/g, ' ').trim(),
          };
        })
        .catch(() => null);
    const releves = [];
    const fin = Date.now() + 20000;
    while (Date.now() < fin) {
      const r = await lire();
      if (r) releves.push(r);
      if (r?.actif && r.h1 === 'Vérifier les étapes') break;
      await new Promise((r2) => setTimeout(r2, 50));
    }
    const dernier = releves[releves.length - 1];
    const attente = releves.filter((r) => !r.actif);
    ok(retardees >= 1, `la lecture de la démo visée a bien été retardée (${retardees})`);
    ok(attente.length >= 10, `le bouton d’envoi reste inactif pendant l’attente (${attente.length} relevés)`);
    ok(
      releves.every((r) => !r.actif || (r.h1 === 'Vérifier les étapes' && r.envoi === 'Ajouter 1 étape')),
      `le bouton n’est jamais actif avant le titre et le texte définitifs (${JSON.stringify(releves.find((r) => r.actif && r.h1 !== 'Vérifier les étapes') ?? null)})`,
    );
    ok(
      !!dernier?.actif && dernier.h1 === 'Vérifier les étapes' && dernier.envoi === 'Ajouter 1 étape',
      `après la réponse : « Vérifier les étapes », « Ajouter 1 étape », bouton actif (${JSON.stringify(dernier)})`,
    );
    await ctx.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
