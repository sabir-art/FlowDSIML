/**
 * Envoi refusé par la base pour la FORME de ce qu'on lui écrit (E12 : « L'envoi a échoué… », à chaque essai,
 * sur un vrai site). La base vérifie chaque ligne ; le faux Supabase, non. Ce test joue la base comme la vraie
 * (mêmes règles que les fonctions `sandbox_ok` et `html_meta_ok` des migrations) :
 *  - démo : un Sandbox qui porte la liste des pages non ajoutées (`skipped`) est refusé tant que la base ne
 *    connaît pas cette clé (contrainte demos_sandbox_check) ;
 *  - étape : un lien relevé qui n'est pas une adresse http(s) (lien e-mail), ou dont l'adresse dépasse
 *    2 000 caractères, fait refuser toute l'étape (contrainte steps_html_ok).
 * Site fictif servi par le test : une page avec un lien e-mail et un lien très long, une page lourde (3 Mo), et
 * une page du site « non ajoutée » (délai dépassé).
 *  1. « Envoyer » aboutit : l'éditeur s'ouvre, aucun message d'échec.
 *  2. La démo est créée sans la liste refusée ; les deux étapes arrivent, avec seulement des liens valables
 *     (l'étape au lien e-mail, refusée une fois, est renvoyée sans lui).
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const LONG = `/recherche?q=${'x'.repeat(2100)}`;
const PAGE1 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>
<body><h1>Catalogue</h1><p><a id="suite" href="/fiche">Voir la fiche</a></p>
<p><a id="ecrire" href="mailto:contact@exemple.example">Nous écrire</a> · <a id="long" href="${LONG}">Recherche</a>
· <a id="aide" href="/aide">Aide</a></p></body></html>`;
// Page lourde : 3 Mo de lignes fictives
const LIGNE = '<tr><td>Article fictif</td><td>Référence 0000</td><td>Quantité 12</td></tr>';
const PAGE2 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche</title></head>
<body><h1>Fiche article</h1><table>${LIGNE.repeat(Math.ceil((3 * 1024 * 1024) / LIGNE.length))}</table></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(req.url.startsWith('/fiche') ? PAGE2 : PAGE1);
});

// ===== Règles de la base, comme dans les migrations =====
const SANDBOX_KEYS = [
  'start',
  'autoLink',
  'unlinked',
  'guide',
  'keyPages',
  'ignoredLinks',
  'guideSteps',
  'live',
];
const sandboxOk = (v) => v === null || Object.keys(v).every((k) => SANDBOX_KEYS.includes(k));
const linkOk = (l) =>
  typeof l.sel === 'string' &&
  l.sel.length >= 1 &&
  l.sel.length <= 500 &&
  /^https?:\/\//.test(l.href ?? '') &&
  l.href.length <= 2000 &&
  (l.label === undefined || (typeof l.label === 'string' && l.label.length <= 120));
const metaOk = (m) => (m.links ?? []).length <= 300 && (m.links ?? []).every(linkOk);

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
      await chrome.storage.local.set({ 'fd.htmlKind': 'sandbox', 'fd.htmlNoticeOk': true });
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
  // Une page du site n'a pas pu être ajoutée (délai dépassé), comme après « Autres pages »
  const manquante = { url: `${SITE}/aide`, title: 'Aide', reason: 'timeout' };
  await popup.evaluate(
    (f) =>
      chrome.storage.local.set({
        'fd.linkedSeries': {
          status: 'done',
          queue: [],
          i: 0,
          added: [],
          passAdded: 0,
          failed: [f],
          unchecked: [],
          rest: [],
        },
      }),
    manquante,
  );
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send', { timeout: 30000 });

  // Base jouée par le test : mêmes refus que la vraie
  const base = { demos: [], steps: [], refusDemo: [], refusEtape: 0 };
  const json = (route, status, body) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  const refus = (route, table, contrainte) =>
    json(route, 400, {
      code: '23514',
      message: `new row for relation "${table}" violates check constraint "${contrainte}"`,
    });
  await ctx.route('**/rest/v1/demos**', (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    const b = req.postDataJSON();
    if (!sandboxOk(b.sandbox ?? null)) {
      base.refusDemo.push(Object.keys(b.sandbox));
      return refus(route, 'demos', 'demos_sandbox_check');
    }
    base.demos.push(b);
    return json(route, 201, { id: b.id });
  });
  await ctx.route('**/rest/v1/steps**', (route) => {
    const req = route.request();
    if (req.method() === 'GET' && /select=id(&|$)/.test(req.url())) return json(route, 200, []);
    if (req.method() !== 'POST') return route.continue();
    const b = req.postDataJSON();
    if (!metaOk(b.html_meta ?? {})) {
      base.refusEtape++;
      return refus(route, 'steps', 'steps_html_ok');
    }
    base.steps.push(b);
    return json(route, 201, null);
  });

  const listee = await review
    .waitForFunction(() => /Pages du site non ajoutées/.test(document.body.textContent), null, {
      timeout: 10000,
    })
    .then(
      () => true,
      () => false,
    );
  ok(listee, 'l’écran de vérification liste la page du site non ajoutée');
  await review.click('#send');
  const fini = await review
    .waitForFunction(
      () =>
        /#\/demos\//.test(location.href) ||
        !!document.querySelector('#srv:not([hidden])') ||
        /L’envoi a échoué/.test(document.body.innerText),
      null,
      { timeout: 60000 },
    )
    .then(
      () => true,
      () => false,
    );
  const texte = review.url().includes('/html-review.html')
    ? await review.evaluate(() => document.body.innerText)
    : '';
  ok(
    base.refusDemo.length === 1 && base.refusDemo[0].includes('skipped'),
    `le cas est bien joué : la base a refusé une fois la démo qui portait la liste (${JSON.stringify(base.refusDemo)})`,
  );
  ok(!/L’envoi a échoué/.test(texte), 'aucun message « L’envoi a échoué »');
  ok(
    base.demos.length === 1 &&
      !('skipped' in (base.demos[0].sandbox ?? {})) &&
      base.demos[0].kind === 'sandbox',
    `la démo est créée, sans la liste refusée (${base.demos.length} démo)`,
  );
  ok(
    base.steps.length === 2 && base.refusEtape === 1,
    `les deux pages arrivent ; l’étape au lien e-mail, refusée une fois, est renvoyée sans lui (${base.steps.length} étapes, ${base.refusEtape} refus)`,
  );

  const liens = base.steps.flatMap((x) => x.html_meta?.links ?? []);
  ok(
    liens.some((l) => l.href === `${SITE}/fiche`) &&
      liens.some((l) => l.href === `${SITE}/aide`) &&
      !liens.some((l) => /^mailto/.test(l.href) || l.href.length > 2000),
    `les liens valables sont gardés, le lien e-mail et le lien trop long ne partent pas (${liens.length} liens)`,
  );
  const lourde = base.steps.find((x) => /fiche/.test(x.html_meta?.url ?? ''));
  ok(
    (lourde?.html_meta?.bytes ?? 0) > 3 * 1024 * 1024,
    `la page lourde est partie (${((lourde?.html_meta?.bytes ?? 0) / 1048576).toFixed(1)} Mo)`,
  );
  ok(
    fini && review.url().includes(`/demos/${base.demos[0]?.id}/edit`),
    `l’éditeur s’ouvre sur la démo (${review.url().split('#')[1]})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
