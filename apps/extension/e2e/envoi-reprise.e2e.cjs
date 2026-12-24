/**
 * Envoi interrompu puis repris (défaut 1 de docs/tech/capture-en-direct.md, priorité du chef du 24/12).
 * Les identifiants de la démo et des étapes étaient tirés à chaque essai : après une coupure au milieu de
 * l'envoi, un second « Envoyer » créait une SECONDE démo et renvoyait les étapes déjà parties.
 * Le test joue la base (unicité des identifiants et des fichiers) et coupe le réseau à la deuxième étape.
 *  1. Coupure pendant l'envoi : l'écran le dit, les captures restent, « Envoyer » redevient disponible.
 *  2. Second « Envoyer » : une seule démo, trois étapes distinctes à leur rang, une bulle par étape, trois
 *     images ; rien en double.
 *  3. L'éditeur s'ouvre sur cette démo ; les captures sont retirées du navigateur.
 * Deux cas : nouvelle démo coupée avant une étape ; ajout à une démo existante coupé entre une étape et sa
 * bulle (aucune démo créée, étapes à la suite du dernier rang, une seule bulle par étape).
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

/**
 * Un cas : `ajout` = démo existante visée (sinon nouvelle démo) ; `coupe` = table dont la 2e insertion tombe
 * pendant une coupure de réseau (`steps` : avant l'étape ; `hotspots` : étape partie, pas encore sa bulle).
 */
async function jouer(cas) {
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
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Catalogue', tabId: a.tabId }),
    { WS, tabId },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  for (const id of ['#a', '#b', '#a']) {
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
  // Base jouée par le test : unicité des identifiants et des fichiers, comme la vraie
  const base = { demos: [], steps: [], hotspots: [], fichiers: [] };
  let coupure = 2; // la 2e insertion (étape ou bulle, selon le cas) tombe pendant une coupure de réseau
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
    if (req.method() !== 'POST') return route.continue();
    if (cas.coupe === 'steps' && --coupure === 0) return route.abort('internetdisconnected');
    const b = req.postDataJSON();
    if (base.steps.some((x) => x.id === b.id)) return doublon(route);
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
        base.hotspots.filter((h) => h.step_id === step).map((h) => ({ id: h.id ?? 'h' })),
      );
    }
    if (req.method() !== 'POST') return route.continue();
    if (cas.coupe === 'hotspots' && --coupure === 0) return route.abort('internetdisconnected');
    const b = req.postDataJSON();
    if (b.id && base.hotspots.some((h) => h.id === b.id)) return doublon(route);
    base.hotspots.push(b);
    return json(route, 201, null);
  });
  await ctx.route('**/storage/v1/object/captures/**', (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const chemin = route.request().url().split('/storage/v1/object/captures/')[1];
    if (base.fichiers.includes(chemin))
      return json(route, 400, {
        statusCode: '409',
        error: 'Duplicate',
        message: 'The resource already exists',
      });
    base.fichiers.push(chemin);
    return json(route, 200, { Key: `captures/${chemin}`, Id: 'x' });
  });

  if (cas.ajout) {
    // Destination : une démo existante (les étapes s'ajoutent à la fin ; le faux serveur dit « dernier rang : 7 »)
    await review.evaluate(async (demo) => {
      const t = (await chrome.storage.local.get('fd.review'))['fd.review'];
      await chrome.storage.local.set({ 'fd.review': { ...t, appendTo: demo, appendTitle: 'Démo CRM' } });
    }, cas.ajout);
    await review.reload();
    await review.waitForSelector('#state.is-done');
    await review.waitForSelector('#rail .rv-thumb');
  }
  const N = cas.nom;
  const demoVisee = cas.ajout ?? null;
  // 1. Premier envoi : coupure à la deuxième insertion
  await review.click('#send');
  await review.waitForSelector('#error:not([hidden])', { timeout: 20000 });
  const apres1 = {
    demos: base.demos.length,
    etapes: base.steps.length,
    texte: (await review.locator('#error-text').innerText()).trim(),
    bouton: await review.locator('#send').isEnabled(),
    vignettes: await review.locator('#rail .rv-thumb').count(),
  };
  ok(
    apres1.demos === (cas.ajout ? 0 : 1) &&
      apres1.etapes === (cas.coupe === 'steps' ? 1 : 2) &&
      apres1.bouton &&
      apres1.vignettes === 3,
    `${N} · coupure pendant l’envoi : captures gardées, « Envoyer » disponible (${JSON.stringify(apres1)})`,
  );
  ok(
    /Pas de connexion à Internet/.test(apres1.texte),
    `${N} · l’écran dit que les captures sont gardées (${apres1.texte})`,
  );

  // 2. Second « Envoyer », réseau revenu
  const parti = review.waitForURL(/#\/demos\/[^/]+\/edit/, { timeout: 30000 }).then(
    () => true,
    () => false,
  );
  await review.click('#send');
  const arrive = await parti;
  ok(
    base.demos.length === (cas.ajout ? 0 : 1),
    `${N} · ${cas.ajout ? 'aucune démo créée' : 'une seule démo'} après la reprise (${base.demos.length})`,
  );
  const demo = demoVisee ?? base.demos[0]?.id;
  const attendus = cas.ajout ? '8,9,10' : '0,1,2';
  const rangs = base.steps.map((x) => x.position).sort((a, b) => a - b);
  ok(
    base.steps.length === 3 && new Set(base.steps.map((x) => x.id)).size === 3 && rangs.join() === attendus,
    `${N} · trois étapes distinctes à leur rang, aucune en double (${base.steps.length} étapes, rangs ${rangs.join()})`,
  );
  const parEtape = base.steps.map((x) => base.hotspots.filter((h) => h.step_id === x.id).length);
  ok(
    base.hotspots.length === 3 && parEtape.every((n) => n === 1),
    `${N} · une bulle par étape (${parEtape.join()})`,
  );
  ok(base.fichiers.length === 3, `${N} · trois images, aucune en double (${base.fichiers.length})`);
  ok(
    base.steps.every((x) => x.demo_id === demo),
    `${N} · toutes les étapes sont dans la même démo`,
  );
  // 3. Fin
  ok(
    arrive && review.url().includes(`/demos/${demo}/edit`),
    `${N} · l’éditeur s’ouvre sur cette démo (${review.url().split('#')[1]})`,
  );
  const restant = await popup.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-pending', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('captures').objectStore('captures').count();
          g.onsuccess = () => res(g.result);
        };
      }),
  );
  ok(restant === 0, `${N} · les captures sont retirées du navigateur après l’envoi (${restant})`);
  await ctx.close();
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await jouer({ nom: 'nouvelle démo', coupe: 'steps' });
  await jouer({ nom: 'ajout à une démo', coupe: 'hotspots', ajout: '22222222-2222-4222-8222-222222222222' });
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
