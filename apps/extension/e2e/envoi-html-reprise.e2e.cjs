/**
 * Envoi d'une copie HTML interrompu puis repris (défaut 1 de docs/tech/capture-en-direct.md). Les identifiants
 * de la démo et des étapes étaient tirés à chaque essai : après une coupure, un second « Envoyer » créait une
 * seconde démo et déposait de nouveau les pages déjà parties.
 * Le test joue la base (unicité des identifiants) et coupe le réseau à l'insertion de la deuxième étape.
 *  1. Coupure pendant l'envoi : l'écran le dit, les pages restent, « Envoyer » redevient disponible.
 *  2. Second « Envoyer » : une seule démo, deux étapes distinctes à leur rang, chaque page déposée une seule
 *     fois (la page déjà déposée avant la coupure n'est pas redéposée).
 *  3. L'éditeur s'ouvre sur cette démo ; les pages sont retirées du navigateur.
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
const PAGE1 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>
<body><h1>Catalogue</h1><p><a id="suite" href="/fiche">Voir la fiche</a></p></body></html>`;
const PAGE2 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche</title></head>
<body><h1>Fiche article</h1><p>Référence 42.</p></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(req.url.startsWith('/fiche') ? PAGE2 : PAGE1);
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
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
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
  await page.locator('#suite').waitFor();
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
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Catalogue',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const attendre = async (n, ms) => {
    const fin2 = Date.now() + ms;
    while (Date.now() < fin2 && ((await status()).steps ?? 0) < n)
      await new Promise((r) => setTimeout(r, 200));
    return (await status()).steps ?? 0;
  };
  await attendre(1, 20000);
  await page.waitForTimeout(1500);
  await page.click('#suite');
  await page.waitForURL(/fiche/);
  ok((await attendre(2, 15000)) === 2, 'deux pages copiées');
  await page.waitForTimeout(1000);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send', { timeout: 30000 });

  // Base jouée par le test : unicité des identifiants, comme la vraie
  const base = { demos: [], steps: [], hotspots: [], depots: 0, noms: [], renvoyees: 0 };
  let coupure = 2; // la 2e insertion d'étape tombe pendant une coupure de réseau
  const json = (route, status, body) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  const doublon = (route) =>
    json(route, 409, { code: '23505', message: 'duplicate key value violates unique constraint' });
  await ctx.route('**/rest/v1/demos**', (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    const b = req.postDataJSON();
    const id = b.id ?? require('crypto').randomUUID();
    if (base.demos.some((d) => d.id === id)) return doublon(route);
    base.demos.push({ ...b, id });
    return json(route, 201, { id });
  });
  await ctx.route('**/rest/v1/steps**', (route) => {
    const req = route.request();
    // Lecture des étapes déjà présentes parmi celles de l'envoi (« id=in.(…) »)
    const parmi = /[?&]id=in\.\(([^)]*)\)/.exec(decodeURIComponent(req.url()))?.[1];
    if (req.method() === 'GET' && parmi !== undefined && /select=id(&|$)/.test(req.url())) {
      const ids = parmi.split(',').map((x) => x.replace(/"/g, ''));
      return json(
        route,
        200,
        base.steps.filter((x) => ids.includes(x.id)).map((x) => ({ id: x.id })),
      );
    }
    if (req.method() !== 'POST') return route.continue();
    if (--coupure === 0) return route.abort('internetdisconnected');
    const b = req.postDataJSON();
    // Comme la vraie base sur un espace à sa limite : étape déjà présente refusée pour la limite du plan
    if (base.steps.some((x) => x.id === b.id)) {
      base.renvoyees++;
      return json(route, 400, { code: 'P0001', message: 'PLAN_LIMIT:steps_per_demo' });
    }
    base.steps.push(b);
    return json(route, 201, null);
  });
  await ctx.route('**/rest/v1/hotspots**', (route) => {
    const req = route.request();
    if (req.method() === 'GET') {
      const step = /step_id=eq\.([^&]+)/.exec(req.url())?.[1];
      return json(
        route,
        200,
        base.hotspots.filter((h) => h.step_id === step).map(() => ({ id: 'h' })),
      );
    }
    if (req.method() !== 'POST') return route.continue();
    base.hotspots.push(req.postDataJSON());
    return json(route, 201, null);
  });
  // Dépôts de pages (copie fixe) : comptés, puis servis par le faux serveur
  await ctx.route('**/functions/v1/html-ingest**', (route) => {
    const b = route.request().postDataJSON();
    if (typeof b?.html === 'string') {
      base.depots++;
      base.noms.push(b.stepId ?? null);
    }
    return route.continue();
  });

  // 1. Premier envoi : coupure à la deuxième étape
  await review.click('#send');
  await review.waitForFunction(
    () => !document.getElementById('send').disabled && /connexion|échoué/i.test(document.body.innerText),
    null,
    {
      timeout: 30000,
    },
  );
  const apres1 = {
    demos: base.demos.length,
    etapes: base.steps.length,
    depots: base.depots,
    texte: await review.evaluate(() => document.body.innerText),
  };
  ok(
    apres1.demos === 1 && apres1.etapes === 1 && apres1.depots === 2,
    `coupure pendant l’envoi : démo créée, 1 étape partie, 2 pages déposées (${JSON.stringify({ ...apres1, texte: undefined })})`,
  );
  ok(
    /Pas de connexion à Internet\. Vos captures sont gardées/.test(apres1.texte),
    'l’écran dit que les captures sont gardées',
  );

  // 2. Second « Envoyer », réseau revenu
  await review.click('#send');
  const fini = await review
    .waitForFunction(
      () => /#\/demos\//.test(location.href) || !!document.querySelector('#srv:not([hidden])'),
      null,
      { timeout: 30000 },
    )
    .then(
      () => true,
      () => false,
    );
  ok(base.demos.length === 1, `une seule démo après la reprise (${base.demos.length})`);
  const rangs = base.steps.map((x) => x.position).sort((a, b) => a - b);
  ok(
    base.steps.length === 2 && new Set(base.steps.map((x) => x.id)).size === 2 && rangs.join() === '0,1',
    `deux étapes distinctes à leur rang, aucune en double (${base.steps.length} étapes, rangs ${rangs.join()})`,
  );
  ok(base.depots === 2, `chaque page déposée une seule fois (${base.depots} dépôts)`);
  const ids = base.steps.map((x) => x.id).sort();
  ok(
    base.noms.every((n) => typeof n === 'string') && [...base.noms].sort().join() === ids.join(),
    `chaque dépôt porte l’identifiant de son étape, pour que le serveur nomme le fichier (${base.noms.length} dépôts)`,
  );
  ok(base.renvoyees === 0, `aucune étape déjà présente n’est renvoyée (${base.renvoyees})`);
  ok(
    base.steps.every((x) => x.demo_id === base.demos[0]?.id),
    'toutes les étapes sont dans la même démo',
  );
  ok(
    base.hotspots.length === 1 && base.hotspots[0].step_id === base.steps.find((x) => x.position === 0)?.id,
    `une bulle, sur la première page (${base.hotspots.length})`,
  );
  ok(
    fini && review.url().includes(`/demos/${base.demos[0]?.id}/edit`),
    `l’éditeur s’ouvre sur cette démo (${review.url().split('#')[1]})`,
  );
  const restant = await popup.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').count();
          g.onsuccess = () => res(g.result);
        };
      }),
  );
  ok(restant === 0, `les pages sont retirées du navigateur après l’envoi (${restant})`);
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
