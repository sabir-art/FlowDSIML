/**
 * D5 et D22 (16/12) : l'extension est en français seul. Navigateur réglé en anglais (en-US, langue et
 * paramètres régionaux) : le popup, la vérification des captures et la vérification HTML s'affichent en
 * français, avec `lang="fr"`, et aucun texte anglais connu n'apparaît.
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

  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
