/**
 * Écran de vérification des captures d'écran : « Retirer » une capture (docs/ux/specs/extension-echecs.md,
 * « Retirer une capture »). On ne pouvait que tout garder ou tout effacer (« Annuler la capture ») : la limite
 * d'étapes de l'offre (D4) et une étape trop lourde (D5) demandent de pouvoir en retirer une.
 *  1. Chaque ligne de « Captures · n » a un bouton « Retirer », nommé « Retirer la capture n ».
 *  2. Un clic retire la capture tout de suite, sans confirmation : la liste, le rail, le titre et le bouton
 *     d'envoi comptent une capture de moins, les suivantes sont renumérotées, et le navigateur ne la garde plus.
 *  3. Un message « Capture 2 retirée » (role=status) propose « Annuler » ; le focus passe au « Retirer » de la
 *     capture suivante.
 *  4. « Annuler » la remet à son rang.
 *  5. Sans « Annuler », le message s'efface au bout de 6 s.
 *  6. La dernière capture ne se retire pas : bouton inactif, avec la raison.
 *  7. L'envoi ne porte que les captures gardées, dans l'ordre.
 * Le test sert lui-même son site (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build WXT_E2E=1,
 * WXT_APP_URL=http://localhost:54400).
 */
const { chromium } = require('playwright');
require('./build-app-url.cjs')();
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
const MOCK = 'http://localhost:54400';
let SITE = '';
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      '<body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1>' +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> ' +
      '<button id="b" style="font-size:18px;padding:10px">Filtrer</button> ' +
      '<button id="c" style="font-size:18px;padding:10px">Exporter</button></p></body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

site.listen(0, async () => {
  SITE = `http://localhost:${site.address().port}`;
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const page = await ctx.newPage();
    await page.goto(`${SITE}/catalogue`);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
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
        }),
      { WS, tabId },
    );
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
    await page.waitForTimeout(800);
    for (const id of ['#a', '#b', '#c']) {
      const n = (await status()).steps;
      await page.locator(id).click({ delay: 120 });
      await until(async () => (await status()).steps > n, 8000);
      await page.waitForTimeout(600);
    }
    const reviewP = ctx.waitForEvent('page', (p) => /review\.html/.test(p.url()));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.setViewportSize({ width: 1440, height: 900 });
    await review.waitForSelector('#send:not([disabled])');
    await review.waitForSelector('#caps-list li');

    /** Ce que montre l'écran : lignes de la liste, rail, titre, bouton d'envoi, message. */
    const vu = () =>
      review.evaluate(() => ({
        lignes: [...document.querySelectorAll('#caps-list li')].map(
          (li) =>
            `${li.querySelector('.rv-cap__n').textContent.trim()} ${li.querySelector('b').textContent.trim()}`,
        ),
        retirer: [...document.querySelectorAll('#caps-list li button')]
          .filter((b) => /^Retirer/.test(b.getAttribute('aria-label') ?? ''))
          .map((b) => ({
            nom: b.getAttribute('aria-label'),
            texte: b.innerText.trim(),
            off: b.disabled || b.getAttribute('aria-disabled') === 'true',
            raison:
              document.getElementById(b.getAttribute('aria-describedby') ?? '')?.innerText.trim() ??
              b.getAttribute('title') ??
              '',
          })),
        rail: document.querySelectorAll('#rail .rv-thumb').length,
        titre: document.querySelector('#caps-title').textContent.trim(),
        envoi: document.querySelector('#send').innerText.trim(),
        message: [...document.querySelectorAll('[role=status]')]
          .filter((e) => e.getBoundingClientRect().height > 0 && /retirée/.test(e.innerText))
          .map((e) => e.innerText.replace(/\s+/g, ' ').trim())
          .join(' '),
        focus: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.id ?? '',
      }));
    /** Ce que le navigateur garde : rang et libellé de chaque capture. */
    const gardees = () =>
      review.evaluate(
        () =>
          new Promise((res) => {
            const req = indexedDB.open('fd-pending');
            req.onsuccess = () => {
              const db = req.result;
              const name = db.objectStoreNames[0];
              const all = db.transaction(name).objectStore(name).getAll();
              all.onsuccess = () => {
                db.close();
                res(all.result.sort((a, b) => a.order - b.order).map((c) => `${c.order} ${c.label}`));
              };
            };
            req.onerror = () => res([]);
          }),
      );

    const avant = await vu();
    ok(
      avant.lignes.length === 3 &&
        avant.retirer.length === 3 &&
        avant.retirer.every(
          (r, i) => r.nom === `Retirer la capture ${i + 1}` && r.texte === 'Retirer' && !r.off,
        ),
      `1. chaque ligne a son bouton « Retirer » — vu : ${JSON.stringify(avant.retirer.map((r) => r.nom))}`,
    );

    // 2 et 3 : la capture du milieu est retirée
    await review
      .getByRole('button', { name: 'Retirer la capture 2' })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await review.waitForTimeout(500);
    const retire = await vu();
    const reste = await gardees();
    ok(
      retire.lignes.length === 2 &&
        /^1 .*Trier/.test(retire.lignes[0]) &&
        /^2 .*Exporter/.test(retire.lignes[1]) &&
        retire.rail === 2 &&
        retire.titre === 'Captures · 2' &&
        /2 captures/.test(retire.envoi),
      `2. la capture est retirée, les suivantes renumérotées — vu : ${JSON.stringify(retire.lignes)}, « ${retire.titre} », « ${retire.envoi} »`,
    );
    ok(
      reste.length === 2 &&
        /^0 /.test(reste[0]) &&
        /^1 /.test(reste[1]) &&
        !reste.some((r) => /Filtrer/.test(r)),
      `2. le navigateur ne la garde plus — gardé : ${JSON.stringify(reste)}`,
    );
    ok(
      /^Capture 2 retirée/.test(retire.message) && /Annuler/.test(retire.message),
      `3. message « Capture 2 retirée » avec « Annuler » (role=status) — vu : « ${retire.message} »`,
    );
    ok(
      retire.focus === 'Retirer la capture 2',
      `3. le focus passe à la capture suivante — focus : « ${retire.focus} »`,
    );

    // 4 : « Annuler » la remet à son rang
    await review
      .locator('[role=status] button', { hasText: 'Annuler' })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await review.waitForTimeout(500);
    const remise = await vu();
    const tout = await gardees();
    ok(
      remise.lignes.length === 3 &&
        /^2 .*Filtrer/.test(remise.lignes[1]) &&
        tout.length === 3 &&
        /^1 .*Filtrer/.test(tout[1]),
      `4. « Annuler » remet la capture à son rang — vu : ${JSON.stringify(remise.lignes)}`,
    );

    // 5 : sans « Annuler », le message s'efface au bout de 6 s ; retrait de la dernière ligne : focus sur la précédente
    await review
      .getByRole('button', { name: 'Retirer la capture 3' })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await review.waitForTimeout(400);
    const dernier = await vu();
    ok(
      dernier.lignes.length === 2 && dernier.focus === 'Retirer la capture 2',
      `3. dernière ligne retirée : le focus passe à la précédente — focus : « ${dernier.focus} »`,
    );
    ok(dernier.message !== '', '5. le message est là juste après le retrait');
    await review.waitForTimeout(4600);
    const encore = (await vu()).message !== '';
    await review.waitForTimeout(2200);
    ok(encore && (await vu()).message === '', '5. il reste 5 s, et s’est effacé à 7 s');

    // 6 : la dernière capture ne se retire pas
    await review
      .getByRole('button', { name: 'Retirer la capture 2' })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await review.waitForTimeout(400);
    const seule = await vu();
    ok(
      seule.lignes.length === 1 &&
        seule.retirer.length === 1 &&
        seule.retirer[0].off &&
        /Une démo garde au moins une étape\. Pour tout effacer, utilisez «\sSupprimer la capture\s»\./.test(
          seule.retirer[0].raison,
        ),
      `6. dernière capture : « Retirer » inactif, avec la raison — vu : ${JSON.stringify(seule.retirer)}`,
    );
    await review
      .getByRole('button', { name: 'Retirer la capture 1' })
      .click({ timeout: 2000, force: true })
      .catch(() => undefined);
    ok(
      (await vu()).lignes.length === 1 && (await gardees()).length === 1,
      '6. un clic dessus ne retire rien',
    );

    // 7 : « Annuler » rend la deuxième, puis l'envoi ne porte que les captures gardées
    await review
      .locator('[role=status] button', { hasText: 'Annuler' })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await review.waitForTimeout(400);
    const depuis = (await (await fetch(`${MOCK}/__log`)).json()).length;
    await review.click('#send');
    const parti = await until(async () => /\/demos\/[^/]+\/edit/.test(review.url()), 20000);
    const log = (await (await fetch(`${MOCK}/__log`)).json()).slice(depuis);
    const etapes = log
      .filter((r) => r.m === 'POST' && /^\/rest\/v1\/steps/.test(r.u) && r.body)
      .flatMap((r) => [JSON.parse(r.body)].flat())
      .map((s) => s.position);
    ok(
      parti && etapes.length === 2 && etapes[1] === etapes[0] + 1,
      `7. l’envoi porte les 2 captures gardées, à la suite (rangs ${JSON.stringify(etapes)})`,
    );
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  await ctx.close();
  site.close();
});
