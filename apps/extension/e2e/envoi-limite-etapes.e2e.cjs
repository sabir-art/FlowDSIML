/**
 * Passage « tout va mal », D4 (docs/ux/specs/extension-echecs.md) : la capture a plus d'étapes que l'offre de
 * l'espace n'en permet par démo. Le serveur refusait l'envoi en plein milieu, et l'écran disait « L'envoi a
 * échoué. Réessayez. ». L'écran connaît maintenant la limite avant d'envoyer.
 *  1. Le bandeau dit la limite, le compte de la capture et combien retirer ; « Envoyer » est inactif (raison en
 *     aria-describedby) ; le compteur dit « Encore 1 étape à retirer ». Rien n'est envoyé.
 *  2. Une étape retirée : le bandeau et le compteur disparaissent, « Envoyer » redevient disponible.
 *  3. « Annuler » le retrait : le bandeau revient, « Envoyer » est de nouveau inactif.
 *  4. Au bon compte, l'envoi part : les étapes gardées arrivent, l'éditeur s'ouvre.
 *  5. Refus en cours d'envoi (limite inconnue avant) : « 1 étape sur 3 est dans la démo. Les 2 autres restent
 *     dans ce navigateur. », avec « Ouvrir la démo » ; pas de « Réessayer ».
 * Captures d'écran et copie HTML. Réponses du serveur posées par le test (aucune donnée réelle). Le test sert
 * lui-même son site (port libre). Usage : voir capture.e2e.cjs (build WXT_E2E=1, WXT_APP_URL=http://localhost:54400).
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
let SITE = '';
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      `<body style="font-family:sans-serif;padding:24px"><h1>Catalogue ${req.url}</h1>` +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> ' +
      '<button id="b" style="font-size:18px;padding:10px">Filtrer</button> ' +
      '<button id="c" style="font-size:18px;padding:10px">Exporter</button> ' +
      `<a id="l" href="${req.url === '/fiche' ? '/tarifs' : '/fiche'}">Suite</a></p></body></html>`,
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
const json = (route, status, body) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  });

/** `limite` : nombre d'étapes par démo de l'offre (connu avant l'envoi) ; null : refus en cours d'envoi. */
async function jouer(mode, limite) {
  const nom = `${mode === 'html' ? 'copie HTML' : 'captures d’écran'}${limite ? '' : ', refus en cours d’envoi'}`;
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  // L'offre de l'espace : lue par l'écran de vérification avant l'envoi
  if (limite) {
    await ctx.route('**/rest/v1/workspaces**', async (r) => {
      if (!/plan_code/.test(r.request().url())) return r.continue();
      return json(r, 200, { plan_code: 'free' });
    });
    await ctx.route('**/rest/v1/plans**', (r) => json(r, 200, { limits: { steps_per_demo: limite } }));
  }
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
        ...(a.mode === 'html' ? { mode: 'html' } : {}),
      }),
    { WS, tabId, mode },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  if (mode === 'html') {
    for (const n of [2, 3]) {
      await page.locator('#l').click();
      await until(async () => (await status()).steps >= n, 10000);
      await page.waitForTimeout(800);
    }
  } else {
    for (const id of ['#a', '#b', '#c']) {
      const n = (await status()).steps;
      await page.locator(id).click({ delay: 120 });
      await until(async () => (await status()).steps > n, 8000);
      await page.waitForTimeout(600);
    }
  }
  const reviewP = ctx.waitForEvent('page', (p) => /review\.html/.test(p.url()));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  const envois = [];
  ctx.on('request', (q) => {
    if (q.method() === 'POST' && /\/rest\/v1\/(demos|steps)|\/storage\/v1\/object|html-ingest/.test(q.url()))
      envois.push(
        q
          .url()
          .replace(/^.*54400/, '')
          .slice(0, 30),
      );
  });
  const vu = () =>
    review.evaluate(() => {
      const b = document.querySelector('#send');
      const d = b.getAttribute('aria-describedby');
      const lim = document.querySelector('#limit');
      return {
        bandeau:
          lim && lim.getBoundingClientRect().height > 0 ? lim.innerText.replace(/\s+/g, ' ').trim() : '',
        compteur: (document.querySelector('#limit-left')?.innerText ?? '').trim(),
        off: b.disabled,
        raison: (d && document.getElementById(d)?.innerText.replace(/\s+/g, ' ').trim()) || '',
        bouton: b.innerText.trim(),
        alerte: [...document.querySelectorAll('[role=alert]:not(#summary):not(#limit)')]
          .filter((e) => e.getBoundingClientRect().height > 0)
          .map((e) => e.innerText.replace(/\s+/g, ' ').trim())
          .join(' '),
      };
    });
  /** Retire la dernière étape (capture 3, ou troisième page). */
  const retirer = async () => {
    if (mode === 'html') {
      // Les pages copiées sont dans un groupe replié : on l'ouvre, puis « Retirer » de la dernière page
      const voir = review.locator('#groups button', { hasText: 'Voir' }).first();
      if (await voir.isVisible().catch(() => false)) await voir.click();
      await review
        .locator('#groups button', { hasText: /^Retirer$/ })
        .last()
        .click({ timeout: 4000 });
    } else await review.getByRole('button', { name: 'Retirer la capture 3' }).click({ timeout: 4000 });
    await review.waitForTimeout(500);
  };

  if (limite) {
    await until(async () => (await vu()).bandeau !== '', 8000);
    const trop = await vu();
    ok(
      /^Votre offre permet 2 étapes par démo, cette capture en a 3\. Retirez 1 étape, puis envoyez\. Rien n’est perdu\s: la capture reste dans ce navigateur\.$/.test(
        trop.bandeau,
      ),
      `${nom} : 1. le bandeau dit la limite et combien retirer — vu : « ${trop.bandeau} »`,
    );
    ok(
      trop.off &&
        trop.raison === trop.bandeau &&
        trop.compteur === 'Encore 1 étape à retirer' &&
        !envois.length,
      `${nom} : 1. « Envoyer » inactif (raison en aria-describedby), compteur « ${trop.compteur} », rien d’envoyé (${envois.length})`,
    );
    await retirer().catch((e) => console.log(`retrait impossible : ${e.message.split('\n')[0]}`));
    const bon = await vu();
    ok(
      bon.bandeau === '' && bon.compteur === '' && !bon.off,
      `${nom} : 2. une étape retirée : plus de bandeau ni de compteur, « Envoyer » disponible — vu : ${JSON.stringify(bon)}`,
    );
    await review
      .locator('[role=status] button', { hasText: 'Annuler' })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await review.waitForTimeout(500);
    const revenu = await vu();
    ok(
      revenu.bandeau !== '' && revenu.off,
      `${nom} : 3. « Annuler » le retrait : le bandeau revient, « Envoyer » inactif`,
    );
    await retirer().catch(() => undefined);
    await review.click('#send', { timeout: 4000 }).catch(() => undefined);
    const parti = await until(async () => /\/demos\/[^/]+\/edit/.test(review.url()), 20000);
    const etapes = envois.filter((u) => /^\/rest\/v1\/steps/.test(u)).length;
    ok(
      parti && (mode === 'html' || etapes === 2),
      `${nom} : 4. au bon compte, l’envoi part (${etapes} étapes) et l’éditeur s’ouvre`,
    );
    return ctx.close();
  }

  // 5 : la limite n'est pas connue avant ; le serveur refuse la deuxième étape
  let etapes = 0;
  await ctx.route('**/rest/v1/steps**', (r) =>
    r.request().method() === 'POST' && ++etapes >= 2
      ? json(r, 400, { code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' })
      : r.continue(),
  );
  await review.waitForSelector('#send:not([disabled])');
  await review.waitForTimeout(600);
  await review.click('#send');
  await until(async () => (await vu()).alerte !== '', 15000);
  const refus = await vu();
  ok(
    /Limite d’étapes par démo atteinte\s: 1 étape sur 3 est dans la démo\. Les 2 autres restent dans ce navigateur\./.test(
      refus.alerte,
    ) &&
      /Ouvrir la démo/.test(refus.alerte) &&
      !/Réessaye/.test(refus.alerte) &&
      refus.bouton !== 'Réessayer',
    `${nom} : 5. le refus dit ce qui est dans la démo et ce qui reste, avec « Ouvrir la démo » — vu : « ${refus.alerte} »`,
  );
  await ctx.close();
}

site.listen(0, async () => {
  SITE = `http://localhost:${site.address().port}`;
  try {
    for (const mode of ['clicks', 'html']) {
      await jouer(mode, 2);
      await jouer(mode, null);
    }
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
    setTimeout(() => process.exit(1), 2000);
  }
  site.close();
});
