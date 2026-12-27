/**
 * Lot 15 (spec UX P1 et P7) : vérification des captures, le bouton dit ce qui va se passer.
 *  1. Une donnée détectée (cochée d'office) : « Masquer et envoyer 2 captures », et chaque vignette porte une
 *     pastille « 1 », nommée « 1 zone masquée ».
 *  2. Toutes les détections décochées : le bouton dit « Envoyer 2 captures » (plus « Masquer et envoyer »),
 *     et aucune pastille « 0 » ne reste sur les vignettes.
 *  3. Une zone tracée à la main : le bouton redevient « Masquer et envoyer 2 captures », pastille « 1 ».
 *  4. Le bandeau du haut suit le même état : « 2 détections · 1 sera masquée », « aucune ne sera masquée ».
 * (Sans aucune détection, une nouvelle démo part sans écran de vérification : L60 §3.)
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
const SHOTS = process.env.SHOTS_DIR;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      '<body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1>' +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> <button id="b" style="font-size:18px;padding:10px">Filtrer</button></p>' +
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
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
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
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Catalogue', tabId: a.tabId }),
    { WS, tabId },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  for (const id of ['#a', '#b']) {
    const n = (await status()).steps;
    await page.locator(id).click({ delay: 120 });
    await until(async () => (await status()).steps > n, 8000);
    await page.waitForTimeout(600);
  }
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForSelector('#state.is-done');
  await review.waitForSelector('#rail .rv-thumb');
  const vue = () =>
    review.evaluate(() => ({
      bouton: document.getElementById('send-text').textContent.trim(),
      bandeau: document.getElementById('summary').textContent.replace(/\s+/g, ' ').trim(),
      vignettes: document.querySelectorAll('#rail .rv-thumb').length,
      pastilles: [...document.querySelectorAll('#rail .rv-pill')].map((p) => ({
        texte: p.textContent.trim(),
        nom: p.getAttribute('aria-label'),
        titre: p.getAttribute('title'),
      })),
    }));
  // Chaque capture montre une adresse e-mail : une détection, cochée d'office
  let v = await vue();
  if (SHOTS) await review.screenshot({ path: `${SHOTS}/verif-bouton-detection.png` });
  ok(
    v.vignettes === 2 && v.bouton === 'Masquer et envoyer 2 captures',
    `une donnée détectée : le bouton dit « Masquer et envoyer 2 captures » (« ${v.bouton} »)`,
  );
  ok(
    /^2 détections · 2 seront masquées /.test(v.bandeau),
    `le bandeau dit ce qui sera flouté (« ${v.bandeau.slice(0, 60)}… »)`,
  );
  ok(
    v.pastilles.length === 2 &&
      v.pastilles.every((p) => p.texte === '1' && p.nom === '1 zone masquée' && p.titre === '1 zone masquée'),
    `chaque vignette porte une pastille « 1 », nommée « 1 zone masquée » (${JSON.stringify(v.pastilles)})`,
  );
  // Les détections décochées une à une, sur chaque capture : plus rien ne sera flouté
  for (let i = 0; i < 2; i++) {
    await review.locator('#rail .rv-thumb').nth(i).click();
    await review.locator('#zones [data-toggle]').first().click();
    await review.waitForTimeout(200);
    if (i === 0) {
      v = await vue();
      ok(
        v.bouton === 'Masquer et envoyer 2 captures' && v.pastilles.length === 1,
        `une zone encore cochée : le bouton ne change pas, une seule pastille (« ${v.bouton} », ${v.pastilles.length})`,
      );
      ok(
        /^2 détections · 1 sera masquée /.test(v.bandeau),
        `le bandeau suit la case décochée (« ${v.bandeau.slice(0, 60)}… »)`,
      );
    }
  }
  v = await vue();
  if (SHOTS) await review.screenshot({ path: `${SHOTS}/verif-bouton-sans-zone.png` });
  ok(
    v.bouton === 'Envoyer 2 captures',
    `rien à flouter : le bouton dit « Envoyer 2 captures » (« ${v.bouton} »)`,
  );
  ok(v.pastilles.length === 0, `aucune pastille « 0 » sur les vignettes (${JSON.stringify(v.pastilles)})`);
  ok(
    /^2 détections · aucune ne sera masquée Vérifiez qu’il s’agit bien de données fictives\.$/.test(
      v.bandeau,
    ),
    `tout décoché : le bandeau dit « aucune ne sera masquée » (« ${v.bandeau} »)`,
  );

  // Une zone tracée à la main sur la capture affichée
  const s = await review.locator('#stage').boundingBox();
  await review.mouse.move(s.x + s.width * 0.3, s.y + s.height * 0.6);
  await review.mouse.down();
  await review.mouse.move(s.x + s.width * 0.5, s.y + s.height * 0.75, { steps: 5 });
  await review.mouse.up();
  await review.waitForTimeout(300);
  v = await vue();
  ok(
    v.bouton === 'Masquer et envoyer 2 captures' && v.pastilles.length === 1 && v.pastilles[0].texte === '1',
    `une zone tracée à la main : le bouton redevient « Masquer et envoyer 2 captures », pastille « 1 » (« ${v.bouton} », ${JSON.stringify(v.pastilles)})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
