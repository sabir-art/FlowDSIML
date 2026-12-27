/**
 * D5 et D22 (16/12) : l'extension est en français seul. Navigateur réglé en anglais (en-US, langue et
 * paramètres régionaux) : le popup, la vérification des captures et la vérification HTML s'affichent en
 * français, avec `lang="fr"`, et aucun texte anglais connu n'apparaît. L'avertissement de la revue liste les données
 * non masquées en français (« A, B et C »), sans virgule d'Oxford.
 * Usage : extension construite pour les tests et faux Supabase lancé (voir capture.e2e.cjs).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const flat = (s) => (s ?? '').replace(/[\s  ]+/g, ' ').trim();

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'en-US',
    channel: 'chromium',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--lang=en-US'],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();

  // Popup (formulaire de connexion)
  await page.goto(`chrome-extension://${extId}/popup.html`);
  // 0.4.25 : le formulaire est replié derrière « Utiliser une autre adresse e‑mail »
  await page.waitForSelector('#login:not([hidden])');
  await page.click('#login-other');
  await page.waitForSelector('#email');
  const nav = await page.evaluate(() => navigator.language);
  ok(/^en/i.test(nav), `navigateur réglé en anglais (navigator.language = ${nav})`);
  ok((await page.evaluate(() => document.documentElement.lang)) === 'fr', 'popup : lang="fr"');
  const popup = flat(await page.locator('body').innerText());
  ok(/Se connecter/.test(popup), 'popup : bouton « Se connecter » en français');
  ok(!/\bSign in\b|\bPassword\b/.test(popup), 'popup : aucun texte anglais (« Sign in », « Password »)');

  // Vérification des captures (page review)
  await page.goto(`chrome-extension://${extId}/review.html`);
  await page.waitForFunction(() => document.title.length > 0);
  ok(
    (await page.evaluate(() => document.documentElement.lang)) === 'fr',
    'vérification des captures : lang="fr"',
  );
  ok(
    /Vérifier les données avant l’envoi/.test(await page.title()),
    `vérification des captures : titre en français (${await page.title()})`,
  );
  ok(
    !/Check data before sending/.test(flat(await page.locator('body').innerText())),
    'vérification des captures : aucun texte anglais',
  );

  // Vérification HTML
  await page.goto(`chrome-extension://${extId}/html-review.html`);
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(500);
  const html = flat(await page.locator('body').innerText());
  ok(
    !/Check before sending/.test(html) && !/Check before sending/.test(await page.title()),
    'vérification HTML : aucun texte anglais',
  );

  // Liste de l'avertissement de la revue (dette du 10/12) : Intl.ListFormat sur la langue de la page, toujours le
  // français, donc « A, B et C », sans virgule d'Oxford (avant : « A, B, and C » avec un navigateur en anglais)
  const site = await ctx.newPage();
  await site.goto('http://localhost:54400/page');
  await page.goto(`chrome-extension://${extId}/popup.html`);
  await page
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await page.fill('#email', 'a@b.c');
  await page.fill('#password', 'x');
  await page.click('button[form=login]');
  await page.waitForSelector('#setup:not([hidden])');
  const tabId = await page.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  await page.evaluate(
    (tabId) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: '11111111-1111-1111-1111-111111111111',
        title: 'Liste',
        tabId,
      }),
    tabId,
  );
  await site.bringToFront();
  await site.waitForTimeout(1500);
  await site.click('#go');
  await site.waitForTimeout(2000);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await page.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('.rv-row');
  for (const t of ['phone', 'email', 'nir'])
    await review.locator(`.rv-row[data-type="${t}"] .rv-switch`).first().click();
  const warn = flat(await review.textContent('#warning'));
  ok(
    /\S, [^,]+ et /.test(warn) && !/, et |, and |\band\b/.test(warn),
    `revue : liste française sans virgule d’Oxford (${warn})`,
  );

  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
