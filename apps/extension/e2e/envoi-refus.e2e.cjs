/**
 * Passage « tout va mal » : le serveur REFUSE l'envoi pour une raison que « Réessayez » ne règle pas. Les deux
 * écrans de vérification disaient « L'envoi a échoué. Réessayez. » (ou, pour la session, « Reconnectez-vous »
 * sans dire où). Les réponses du serveur sont remplacées par le test (aucune donnée réelle).
 * Pour chaque refus, en captures d'écran et en copie HTML :
 *  1. le message dit ce qui s'est passé, en français, et que les captures restent dans le navigateur ;
 *  2. il ne dit pas « Réessayez » quand réessayer ne sert à rien ;
 *  3. les captures sont toujours là et le bouton d'envoi redevient disponible ;
 *  4. la cause levée, le même bouton envoie (aucune étape à refaire).
 * Refus joués : session expirée ; droits retirés ou espace supprimé ; limite d'étapes de l'offre ; envoi trop
 * lourd. Le test sert lui-même son site (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build
 * WXT_E2E=1, WXT_APP_URL=http://localhost:54400).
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
      '<button id="b" style="font-size:18px;padding:10px">Filtrer</button> <a id="l" href="/fiche">Fiche</a></p>' +
      '</body></html>',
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
const ecrit = (route) => ['POST', 'PUT', 'PATCH'].includes(route.request().method());

/** Les refus : ce que répond le serveur, et ce que l'écran doit dire. */
const REFUS = [
  {
    nom: 'session expirée',
    pose: async (ctx) => {
      await ctx.route('**/rest/v1/**', (r) => json(r, 401, { code: 'PGRST301', message: 'JWT expired' }));
      await ctx.route('**/storage/v1/**', (r) =>
        json(r, 400, { statusCode: '403', error: 'Unauthorized', message: 'jwt expired' }),
      );
      await ctx.route('**/functions/v1/**', (r) => json(r, 401, { code: 401, message: 'Invalid JWT' }));
    },
    dit: /Votre session a expiré\./,
    ou: /icône TutoClick/,
  },
  {
    nom: 'droits retirés ou espace supprimé',
    pose: async (ctx) => {
      await ctx.route('**/rest/v1/demos**', (r) =>
        ecrit(r)
          ? json(r, 403, {
              code: '42501',
              message: 'new row violates row-level security policy for table "demos"',
            })
          : r.continue(),
      );
    },
    dit: /Vous ne pouvez plus créer de démo dans cet espace\./,
  },
  {
    nom: 'limite d’étapes de l’offre',
    pose: async (ctx) => {
      const refus = { code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' };
      await ctx.route('**/rest/v1/steps**', (r) => (ecrit(r) ? json(r, 400, refus) : r.continue()));
    },
    dit: /Limite d’étapes par démo atteinte\./,
  },
  {
    nom: 'envoi trop lourd',
    pose: async (ctx) => {
      await ctx.route('**/storage/v1/object/**', (r) =>
        ecrit(r)
          ? json(r, 413, {
              statusCode: '413',
              error: 'Payload too large',
              message: 'The object exceeded the maximum allowed size',
            })
          : r.continue(),
      );
      await ctx.route('**/functions/v1/html-ingest**', (r) => json(r, 413, { error: 'TOO_BIG' }));
    },
    dit: /trop lourde pour être envoyée\./,
  },
];

async function jouer(mode, refus) {
  const nom = `${mode === 'html' ? 'copie HTML' : 'captures d’écran'}, ${refus.nom}`;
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
    await page.locator('#l').click();
    await until(async () => (await status()).steps >= 2, 10000);
  } else {
    for (const id of ['#a', '#b']) {
      const n = (await status()).steps;
      await page.locator(id).click({ delay: 120 });
      await until(async () => (await status()).steps > n, 8000);
      await page.waitForTimeout(600);
    }
  }
  const pris = (await status()).steps;
  const reviewP = ctx.waitForEvent('page', (p) => /review\.html/.test(p.url()));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForSelector('#send:not([disabled])');
  await review.waitForTimeout(600);

  await refus.pose(ctx);
  await review.click('#send');
  // Message d'erreur de l'écran (bandeau role=alert ; le résumé de l'analyse des captures n'en est pas un)
  const alerte = () =>
    review.evaluate(() =>
      [...document.querySelectorAll('[role=alert]:not(#summary)')]
        .filter((e) => e.getBoundingClientRect().height > 0)
        .map((e) => e.innerText.replace(/\s+/g, ' ').trim())
        .join(' '),
    );
  await until(async () => (await alerte()) !== '', 10000);
  const vu = await alerte();
  ok(
    refus.dit.test(vu) && (!refus.ou || refus.ou.test(vu)),
    `${nom} : le message dit la cause — vu : « ${vu} »`,
  );
  ok(/rest(ent)? dans ce navigateur/.test(vu), `${nom} : il dit que les captures restent dans ce navigateur`);
  ok(!/Réessayez/.test(vu), `${nom} : il ne dit pas « Réessayez »`);
  ok(
    await until(() => review.evaluate(() => !document.querySelector('#send').disabled), 5000),
    `${nom} : le bouton d’envoi redevient disponible`,
  );

  // La cause levée (session retrouvée, droits rendus, place faite) : le même bouton envoie tout
  await ctx.unrouteAll({ behavior: 'wait' });
  await review.click('#send');
  const parti = await until(async () => /\/demos\/[^/]+\/edit/.test(review.url()), 20000);
  ok(parti, `${nom} : la cause levée, le même bouton envoie les ${pris} étapes, sans rien refaire`);
  await ctx.close();
}

site.listen(0, async () => {
  SITE = `http://localhost:${site.address().port}`;
  const seul = process.env.REFUS;
  try {
    for (const mode of ['clicks', 'html'])
      for (const refus of REFUS) if (!seul || refus.nom.includes(seul)) await jouer(mode, refus);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  site.close();
});
