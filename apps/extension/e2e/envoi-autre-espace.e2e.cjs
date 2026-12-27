/**
 * Passage « tout va mal », D3 (docs/ux/specs/extension-echecs.md) : les droits sur l'espace sont retirés (ou
 * l'espace supprimé) pendant la capture d'une nouvelle démo. L'écran de vérification ne savait dire que
 * « L'envoi a échoué » ; la capture n'avait nulle part où aller. Attendu, en captures d'écran et en copie HTML :
 *  1. le refus dit la cause, et « Envoyer » attend un autre espace (raison en aria-describedby) ;
 *  2. « Choisir un autre espace » liste les seuls espaces où la personne peut créer une démo (ni l'espace
 *     refusé, ni ceux où elle n'est que lectrice), avec le rendu du menu du popup (membres, rôle) ;
 *  3. l'espace choisi : « La démo sera créée dans « Formation interne ». Ses règles de partage s'appliqueront. »,
 *     bouton « Envoyer dans « Formation interne » » ;
 *  4. l'envoi crée la démo dans cet espace, images et pages comprises, et l'éditeur s'ouvre ;
 *  5. copie HTML : si l'espace choisi a désactivé les captures HTML, l'écran le dit avant l'envoi et
 *     « Envoyer » reste inactif ; sans autre espace, il renvoie vers un administrateur.
 * Réponses du serveur posées par le test (aucune donnée réelle). Le test sert lui-même son site (port libre).
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1, WXT_APP_URL=http://localhost:54400).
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
const MOCK = 'http://localhost:54400';
const ACME = '11111111-1111-1111-1111-111111111111';
const FORMATION = '33333333-3333-4333-8333-333333333333';
const ARCHIVES = '44444444-4444-4444-8444-444444444444';
const membres = (list) => fetch(`${MOCK}/__members`, { method: 'POST', body: JSON.stringify(list) });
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

/** `htmlFerme` : l'espace « Formation interne » a désactivé les captures HTML (cas 5). */
async function jouer(mode, htmlFerme = false) {
  const nom = `${mode === 'html' ? 'copie HTML' : 'captures d’écran'}${htmlFerme ? ', espace sans capture HTML' : ''}`;
  await membres([
    { id: ACME, name: 'Acme', role: 'owner', count: 1 },
    { id: FORMATION, name: 'Formation interne', role: 'editor', count: 3 },
    { id: ARCHIVES, name: 'Archives', role: 'viewer', count: 8 },
  ]);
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
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.ACME,
        title: 'Catalogue',
        tabId: a.tabId,
        ...(a.mode === 'html' ? { mode: 'html' } : {}),
      }),
    { ACME, tabId, mode },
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
  const reviewP = ctx.waitForEvent('page', (p) => /review\.html/.test(p.url()));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForSelector('#send:not([disabled])');
  await review.waitForTimeout(600);

  // Pendant la capture, la personne a perdu ses droits sur Acme : elle n'y est plus que lectrice
  await membres([
    { id: ACME, name: 'Acme', role: 'viewer', count: 1 },
    { id: FORMATION, name: 'Formation interne', role: 'editor', count: 3 },
    { id: ARCHIVES, name: 'Archives', role: 'viewer', count: 8 },
  ]);
  const demos = [];
  const depots = [];
  await ctx.route('**/rest/v1/demos**', (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    const b = r.request().postDataJSON();
    demos.push(b.workspace_id);
    return b.workspace_id === ACME
      ? json(r, 403, {
          code: '42501',
          message: 'new row violates row-level security policy for table "demos"',
        })
      : r.continue();
  });
  ctx.on('request', (q) => {
    if (q.method() !== 'GET' && /\/storage\/v1\/object\/|\/functions\/v1\/html-ingest/.test(q.url()))
      depots.push(q.url() + (q.postData()?.slice(0, 400) ?? ''));
  });
  if (htmlFerme)
    await ctx.route('**/rest/v1/workspaces**', (r) =>
      r.request().url().includes(FORMATION)
        ? json(r, 200, { settings: { htmlCapture: { mode: 'disabled', domains: [] } } })
        : r.continue(),
    );

  await review.click('#send');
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
    /Vous ne pouvez plus créer de démo dans l’espace «\sAcme\s»\. Rien n’a été envoyé\s: vos captures restent dans ce navigateur\./.test(
      vu,
    ) && !/Demandez l’accès/.test(vu),
    `${nom} : le refus dit la cause, sans renvoyer vers un administrateur — vu : « ${vu} »`,
  );
  const choisir = review.getByRole('button', { name: 'Choisir un autre espace' });
  const raison = await review.evaluate(() => {
    const b = document.querySelector('#send');
    const d = b.getAttribute('aria-describedby');
    return {
      off: b.disabled || b.getAttribute('aria-disabled') === 'true',
      dit: !!d && !!document.getElementById(d)?.innerText.trim(),
    };
  });
  ok(
    (await choisir.isVisible().catch(() => false)) && raison.off && raison.dit,
    `${nom} : « Choisir un autre espace » est proposé ; « Envoyer » attend ce choix (raison en aria-describedby)`,
  );

  await choisir.click().catch(() => undefined);
  const liste = await review.evaluate(() =>
    [...document.querySelectorAll('[role=menu] [role=menuitemradio]')]
      .filter((e) => e.getBoundingClientRect().height > 0)
      .map((e) => e.innerText.replace(/\s+/g, ' ').trim()),
  );
  ok(
    liste.length === 1 && /^F ?Formation interne 3 membres · Éditeur$/.test(liste[0]),
    `${nom} : la liste ne propose que l’espace où créer une démo — vu : ${JSON.stringify(liste)}`,
  );
  await review
    .getByRole('menuitemradio', { name: /Formation interne/ })
    .click()
    .catch(() => undefined);
  const etat = async () => ({
    dit: await review.evaluate(() =>
      [...document.querySelectorAll('[role=status],[role=alert]:not(#summary)')]
        .filter((e) => e.getBoundingClientRect().height > 0)
        .map((e) => e.innerText.replace(/\s+/g, ' ').trim())
        .join(' '),
    ),
    bouton: await review.evaluate(() => document.querySelector('#send').innerText.trim()),
    off: await review.evaluate(() => document.querySelector('#send').disabled),
  });
  await review.waitForTimeout(1200);
  const choisi = await etat();
  if (htmlFerme) {
    ok(
      /Les captures HTML sont désactivées dans l’espace «\sFormation interne\s»\. Demandez l’accès à un administrateur de l’espace\./.test(
        choisi.dit,
      ) && choisi.off,
      `${nom} : l’écran dit que cet espace refuse les captures HTML (aucun autre espace : demander l’accès), « Envoyer » reste inactif — vu : « ${choisi.dit.slice(-160)} »`,
    );
    ok(demos.every((w) => w === ACME) && !depots.length, `${nom} : rien n’est envoyé`);
    return ctx.close();
  }
  ok(
    /La démo sera créée dans «\sFormation interne\s»\. Ses règles de partage s’appliqueront\./.test(
      choisi.dit,
    ),
    `${nom} : l’écran dit où la démo sera créée — vu : « ${choisi.dit.slice(-140)} »`,
  );
  ok(
    !choisi.off && /^Envoyer dans «\sFormation interne\s»$/.test(choisi.bouton),
    `${nom} : le bouton dit « ${choisi.bouton} » et redevient disponible`,
  );
  await review.click('#send').catch(() => undefined);
  const parti = await until(async () => /\/demos\/[^/]+\/edit/.test(review.url()), 20000);
  ok(
    parti && demos.at(-1) === FORMATION && demos.filter((w) => w === FORMATION).length === 1,
    `${nom} : la démo est créée dans « Formation interne », une seule fois, et l’éditeur s’ouvre`,
  );
  ok(
    depots.length > 0 && depots.every((d) => d.includes(FORMATION) && !d.includes(ACME)),
    `${nom} : images et pages sont déposées dans cet espace (${depots.length} dépôts), rien dans Acme`,
  );
  await ctx.close();
}

site.listen(0, async () => {
  SITE = `http://localhost:${site.address().port}`;
  try {
    await jouer('clicks');
    await jouer('html');
    await jouer('html', true);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  await membres(null);
  site.close();
});
