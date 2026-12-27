/**
 * Vérification des captures quand le serveur tarde (0.4.27). L'écran lit la limite d'étapes de l'offre avant
 * de se dire prêt. Pendant cette attente, le bouton d'envoi n'est jamais sans nom : il dit « Envoyer », inactif
 * (aria-disabled). L'écran ne se dit prêt (« Analyse terminée ») qu'avec le texte définitif du bouton.
 * La demande de l'offre (workspaces?select=plan_code) est retardée de 2,5 s par le test.
 * Usage : comme capture.e2e.cjs (WXT_APP_URL=http://localhost:54400 obligatoire), puis
 * node e2e/verification-serveur-lent.e2e.cjs.
 */
const { chromium } = require('playwright');
// L'éditeur s'ouvre après l'envoi sur le faux serveur : construction vérifiée avant tout
require('./build-app-url.cjs')();
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';

(async () => {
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
  const until = async (f, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await f()) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  };

  // Onglet de l'app déjà ouvert : c'est lui qui recevra l'éditeur
  const app = await ctx.newPage();
  await app.goto('http://localhost:54400/#/demos');
  const page = await ctx.newPage();
  await page.goto('http://localhost:54400/propre');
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
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const tabId = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/propre*' }))[0].id,
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Projets',
        tabId: a.tabId,
        mode: 'clicks',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  await page.locator('[data-fd-ui]').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(600);
  await page.click('#nouveau');
  ok(await until(async () => (await status()).steps === 1), 'première étape capturée');
  await page.waitForTimeout(500);
  await page.click('#filtrer');
  ok(await until(async () => (await status()).steps === 2), 'deuxième étape capturée');
  await page.waitForTimeout(500);

  // La demande de l'offre est retardée : l'écran de vérification attend sa réponse
  const RETARD = 2500;
  let retardees = 0;
  await ctx.route('**/rest/v1/workspaces*', async (route) => {
    if (/plan_code/.test(route.request().url())) {
      retardees += 1;
      await new Promise((r) => setTimeout(r, RETARD));
    }
    await route.continue();
  });
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'), { timeout: 15000 });
  await page.evaluate(() => document.querySelector('[data-fd-ui]').shadowRoot.querySelector('.fin').click());
  const review = await reviewP;
  // Relevés rapprochés, de l'ouverture jusqu'à l'écran prêt
  const lire = () =>
    review
      .evaluate(() => {
        const send = document.querySelector('#send');
        return {
          pret: !!document.querySelector('#state.is-done'),
          texte: (document.querySelector('#send-text')?.textContent ?? '').trim(),
          inactif: send?.getAttribute('aria-disabled') === 'true',
          bloque: !!send?.disabled,
          vivant: !!send?.closest('[aria-live]') || send?.hasAttribute('aria-live'),
        };
      })
      .catch(() => null);
  const releves = [];
  const fin = Date.now() + 20000;
  while (Date.now() < fin) {
    const r = await lire();
    if (r) releves.push(r);
    if (r?.pret) break;
    await new Promise((r2) => setTimeout(r2, 50));
  }
  const attente = releves.filter((r) => !r.pret && r.texte);
  const dernier = releves[releves.length - 1];
  ok(retardees >= 1, `la demande de l’offre a bien été retardée (${retardees})`);
  ok(
    attente.length >= 10,
    `l’écran attend la réponse du serveur avant de se dire prêt (${attente.length} relevés en attente)`,
  );
  ok(
    releves.every((r) => r.pret || r.texte === '' || (r.texte === 'Envoyer' && r.inactif && !r.vivant)),
    `en attente, le bouton dit « Envoyer », inactif (aria-disabled), sans annonce (${[...new Set(attente.map((r) => r.texte))].join(' / ')})`,
  );
  ok(
    !!dernier?.pret && dernier.texte === 'Envoyer 2 captures' && !dernier.inactif && !dernier.bloque,
    `écran prêt : le bouton a son texte définitif et il est actif (${JSON.stringify(dernier)})`,
  );
  ok(
    releves.every((r) => !r.pret || r.texte !== ''),
    'l’écran ne se dit jamais prêt avec un bouton sans texte',
  );
  // Un clic pendant l'attente n'aurait rien envoyé : après la réponse, l'envoi part normalement
  await review.click('#send');
  ok(
    await until(async () => ctx.pages().some((p) => /#\/demos\/[^/]+\/edit/.test(p.url())), 20000),
    'après la réponse, « Envoyer » envoie et l’éditeur s’ouvre',
  );
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
