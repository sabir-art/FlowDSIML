/**
 * Banc de recette UX du passage « tout va mal » (docs/ux/specs/extension-echecs.md) : une image par cas, en
 * clair et en sombre, en captures d'écran et en copie HTML.
 *  - D1 : extension mise à jour pendant une capture (carte « La capture s'est arrêtée ») ; en vidéo,
 *    « L'enregistrement s'est arrêté », quelque chose de filmé ou rien encore ;
 *  - D2 à D6 : envoi refusé (session expirée, puis « Vous êtes reconnecté. » ; droits retirés ; limite
 *    d'étapes ; envoi trop lourd ; panne du serveur) ;
 *  - D3 avec un autre espace possible : « Choisir un autre espace », la liste, l'espace choisi ;
 *  - D4 avant l'envoi (limite d'étapes dépassée), et « Retirer » une capture (message, dernière capture inactive).
 * Site fictif servi par le banc (adresse en « .example »). Les refus sont ceux de e2e/refus-envoi.cjs.
 * Hors CI : ce sont des images à regarder. Les textes sont contrôlés par e2e/envoi-refus.e2e.cjs et
 * e2e/capture-extension-rechargee.e2e.cjs.
 * Usage : node e2e/banc/echecs-captures.cjs DOSSIER   (build WXT_E2E=1, faux Supabase lancé ; le dossier reste
 * hors du dépôt).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { REFUS } = require('../refus-envoi.cjs');
const OUT = process.argv[2];
if (!OUT) throw new Error('Usage : node e2e/banc/echecs-captures.cjs DOSSIER');
fs.mkdirSync(OUT, { recursive: true });
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const WS = '11111111-1111-1111-1111-111111111111';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const membres = (list) =>
  fetch('http://localhost:54400/__members', { method: 'POST', body: JSON.stringify(list) });
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await pause(100);
  }
  return false;
};
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      `<body style="font-family:sans-serif;padding:24px"><h1>Catalogue ${req.url}</h1>` +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> ' +
      '<button id="b" style="font-size:18px;padding:10px">Filtrer</button> <a id="l" href="/fiche">Fiche</a></p>' +
      '</body></html>',
  );
});

/**
 * Ouvre un navigateur au thème voulu et capture deux étapes ; rend de quoi poursuivre. En vidéo : lance
 * l'enregistrement et attend `videoMs`.
 */
async function capturer(SITE, theme, mode, videoMs = 0) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-shots-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    colorScheme: theme,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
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
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Catalogue',
        tabId: a.tabId,
        ...(a.mode === 'html' ? { mode: 'html' } : {}),
        ...(a.mode === 'video' ? { mode: 'video', streamId: 'fd-e2e-faux-flux' } : {}),
      }),
    { WS, tabId, mode },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  if (mode === 'video') {
    // Vidéo : on laisse passer le décompte (ou non), sans clic
    await pause(videoMs);
    return { ctx, page, popup };
  }
  await pause(800);
  if (mode === 'html') {
    await page.locator('#l').click();
    await until(async () => (await status()).steps >= 2, 10000);
  } else {
    for (const id of ['#a', '#b']) {
      const n = (await status()).steps;
      await page.locator(id).click({ delay: 120 });
      await until(async () => (await status()).steps > n, 8000);
      await pause(600);
    }
  }
  return { ctx, page, popup };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  // D1 en vidéo (faux flux des tests) : quelque chose a été filmé, puis rien encore (pendant le décompte)
  for (const theme of ['light', 'dark'])
    for (const cas of ['filme', 'rien-filme']) {
      const { ctx, page, popup } = await capturer(SITE, theme, 'video', cas === 'filme' ? 6500 : 700);
      await popup.evaluate(() => chrome.runtime.reload()).catch(() => undefined);
      await pause(2500);
      await page.screenshot({ path: `${OUT}/${theme}-video-d1-mise-a-jour-${cas}.png` });
      await ctx.close();
    }
  for (const theme of ['light', 'dark'])
    for (const mode of ['clicks', 'html']) {
      const nom = (cas) => `${OUT}/${theme}-${mode === 'html' ? 'html' : 'ecran'}-${cas}.png`;
      // D1 : l'extension est rechargée, la barre laisse la place à la carte
      {
        const { ctx, page, popup } = await capturer(SITE, theme, mode);
        // La barre de la page d'arrivée (copie HTML) doit être posée avant le rechargement
        await pause(1500);
        await popup.evaluate(() => chrome.runtime.reload()).catch(() => undefined);
        await pause(2500);
        await page.screenshot({ path: nom('d1-mise-a-jour') });
        await ctx.close();
      }
      for (const [i, refus] of REFUS.entries()) {
        const { ctx, popup } = await capturer(SITE, theme, mode);
        const reviewP = ctx.waitForEvent('page', (p) => /review\.html/.test(p.url()));
        await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
        const review = await reviewP;
        await review.setViewportSize({ width: 1280, height: 800 });
        await review.waitForSelector('#send:not([disabled])');
        await pause(600);
        await refus.pose(ctx);
        await review.click('#send');
        await until(
          () => review.evaluate(() => !!document.querySelector('[role=alert]:not(#summary):not([hidden])')),
          10000,
        );
        await pause(400);
        const cas = `d${i + 2}-${refus.nom.replace(/[^a-zà-ÿ]+/gi, '-')}`;
        await review.screenshot({ path: nom(cas) });
        if (refus.session) {
          const loginP = ctx.waitForEvent('page', { predicate: (p) => /popup\.html/.test(p.url()) });
          await review.getByRole('button', { name: 'Se reconnecter' }).click();
          const login = await loginP;
          await login.waitForSelector('#login:not([hidden])', { state: 'visible' });
          await ctx.unrouteAll({ behavior: 'wait' });
          await login
            .locator('#login-other:visible')
            .click({ timeout: 3000 })
            .catch(() => undefined);
          await login.fill('#email', 'a@b.c');
          await login.fill('#password', 'x');
          await login.click('button[form=login]');
          await review.bringToFront();
          await until(
            () => review.evaluate(() => /Vous êtes reconnecté/.test(document.body.innerText)),
            8000,
          );
          await pause(300);
          await review.screenshot({ path: nom(`${cas}-reconnecte`) });
        }
        await ctx.close();
      }
      // D4 avant l'envoi : la limite d'étapes de l'offre est dépassée ; puis une étape retirée (message, compteur)
      {
        const { ctx, popup } = await capturer(SITE, theme, mode);
        await ctx.route('**/rest/v1/workspaces**', (r) =>
          /plan_code/.test(r.request().url())
            ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"plan_code":"free"}' })
            : r.continue(),
        );
        await ctx.route('**/rest/v1/plans**', (r) =>
          r.fulfill({
            status: 200,
            contentType: 'application/json',
            body: '{"limits":{"steps_per_demo":1}}',
          }),
        );
        const reviewP = ctx.waitForEvent('page', (p) => /review\.html/.test(p.url()));
        await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
        const review = await reviewP;
        await review.setViewportSize({ width: 1280, height: 800 });
        await review.waitForSelector('#limit:not([hidden])', { timeout: 10000 });
        await pause(500);
        await review.screenshot({ path: nom('d4-limite-avant-envoi') });
        if (mode !== 'html') {
          await review.getByRole('button', { name: 'Retirer la capture 2' }).click();
          await pause(500);
          await review.locator('#caps').scrollIntoViewIfNeeded();
          await review.screenshot({ path: nom('retirer-capture-message') });
        }
        await ctx.close();
      }
      // D3 avec un autre espace possible : bouton « Choisir un autre espace », liste ouverte, espace choisi
      {
        await membres([
          { id: WS, name: 'Acme', role: 'owner', count: 1 },
          { id: '33333333-3333-4333-8333-333333333333', name: 'Formation interne', role: 'editor', count: 3 },
          { id: '44444444-4444-4444-8444-444444444444', name: 'Support clients', role: 'admin', count: 12 },
        ]);
        const { ctx, popup } = await capturer(SITE, theme, mode);
        const reviewP = ctx.waitForEvent('page', (p) => /review\.html/.test(p.url()));
        await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
        const review = await reviewP;
        await review.setViewportSize({ width: 1280, height: 800 });
        await review.waitForSelector('#send:not([disabled])');
        await pause(600);
        await REFUS.find((r) => /droits/.test(r.nom)).pose(ctx);
        await review.click('#send');
        const choisir = review.getByRole('button', { name: 'Choisir un autre espace' });
        await choisir.waitFor({ state: 'visible', timeout: 10000 });
        await pause(300);
        await review.screenshot({ path: nom('d3-autre-espace-1-refus') });
        await choisir.click();
        await pause(300);
        await review.screenshot({ path: nom('d3-autre-espace-2-liste') });
        await review.getByRole('menuitemradio', { name: /Formation interne/ }).click();
        await pause(1200);
        await review.screenshot({ path: nom('d3-autre-espace-3-choisi') });
        await ctx.close();
        await membres(null);
      }
    }
  site.close();
  console.log(`Images : ${OUT}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
