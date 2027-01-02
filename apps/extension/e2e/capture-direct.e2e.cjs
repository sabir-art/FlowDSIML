/**
 * r013, voie A (docs/tech/capture-en-direct.md §4.2) : l'app montre les étapes de la capture en cours, que
 * l'extension garde dans le navigateur. Le test joue l'app : une page de son origine interroge l'extension.
 *  1. Hors capture : `none`. Autre origine : le canal n'existe pas. Clé en trop : refus.
 *  2. Capture démarrée : `recording`, identifiant de démo définitif dès le démarrage, nouvelle démo.
 *  3. Deux clics : deux étapes dans l'ordre, avec leur vignette de 320 px ; une étape que l'app a déjà
 *     (`have`) revient sans vignette. Éditeur d'une autre démo : `none`.
 *  4. Pause : `paused`. `fd:live-image` : l'étape en grand (1 280 px au plus, 1 Mo au plus).
 *  5. « Terminer » : `review` ; `fd:live-focus` met la vérification devant.
 *  6. Envoi coupé : `stopped` et le nombre d'étapes arrivées ; envoi repris : `sent`, avec la MÊME démo que
 *     celle annoncée au démarrage, et les mêmes identifiants d'étapes.
 *  7. Déconnecté : `signed-out`.
 *  8. Copie HTML : l'étape a son identifiant et son nom, pas de vignette (l'app montre une icône de page).
 * Rien n'est envoyé au serveur avant « Envoyer ». Usage : voir capture.e2e.cjs (build WXT_E2E=1, WXT_APP_URL
 * sur le faux serveur).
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
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const dire = (page, m) =>
    page.evaluate(
      ([id, m]) =>
        new Promise((resolve) => {
          if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return resolve('no-channel');
          chrome.runtime.sendMessage(id, m, (r) => resolve(chrome.runtime.lastError ? 'no-response' : r));
        }),
      [extId, m],
    );
  const app = await ctx.newPage();
  await app.goto('http://localhost:54400/page');
  const ailleurs = await ctx.newPage();
  await ailleurs.goto('http://127.0.0.1:54400/page');
  const live = (extra = {}) => dire(app, { type: 'fd:live', v: 1, demoId: null, have: [], ...extra });
  const taille = (url) =>
    app.evaluate(
      (u) =>
        new Promise((res) => {
          const i = new Image();
          i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight });
          i.onerror = () => res(null);
          i.src = u;
        }),
      url,
    );

  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);

  // 7 (avant connexion). Déconnecté
  const deco = await live();
  ok(deco?.ok === false && deco.error === 'signed-out', `déconnecté : refus (${JSON.stringify(deco)})`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');

  // 1. Hors capture
  const rien = await live();
  ok(
    rien?.ok === true && rien.state === 'none' && Object.keys(rien).length === 2,
    `hors capture : none, sans autre champ (${JSON.stringify(rien)})`,
  );
  ok(
    (await dire(ailleurs, { type: 'fd:live', v: 1, demoId: null, have: [] })) === 'no-channel',
    'autre origine : le canal n’existe pas',
  );
  const entrop = await live({ extra: 1 });
  ok(entrop?.ok === false && entrop.error === 'schema', `clé en trop : refus (${JSON.stringify(entrop)})`);

  // 2. Capture démarrée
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
  const debut = await live();
  ok(
    debut?.state === 'recording' &&
      UUID.test(debut.demoId) &&
      debut.newDemo === true &&
      debut.workspaceId === WS &&
      debut.mode === 'clicks' &&
      debut.afterStepId === null &&
      debut.steps.length === 0 &&
      debut.done === 0,
    `capture démarrée : recording, démo ${String(debut?.demoId).slice(0, 8)}… fixée dès le démarrage, aucune étape (${JSON.stringify({ ...debut, demoId: undefined })})`,
  );
  const DEMO = debut?.demoId;

  // 3. Deux clics
  for (const id of ['#a', '#b']) {
    const n = (await status()).steps;
    await page.locator(id).click({ delay: 120 });
    await until(async () => (await status()).steps > n, 8000);
    await page.waitForTimeout(600);
  }
  const deux = await live();
  const t0 = deux?.steps?.[0]?.thumb ? await taille(deux.steps[0].thumb) : null;
  ok(
    deux?.state === 'recording' &&
      deux.demoId === DEMO &&
      deux.steps.length === 2 &&
      deux.steps.every((x) => UUID.test(x.id) && typeof x.title === 'string' && x.title.length > 0),
    `deux clics : deux étapes dans l’ordre, avec leur identifiant et leur titre (${JSON.stringify((deux?.steps ?? []).map((x) => x.title))})`,
  );
  ok(
    !!t0 &&
      t0.w === 320 &&
      deux.steps.every((x) => /^data:image\/webp;base64,/.test(x.thumb ?? '') && x.thumb.length < 60000),
    `chaque étape a sa vignette de 320 px, légère (${JSON.stringify(t0)}, ${deux?.steps?.map((x) => x.thumb?.length).join(' et ')} caractères)`,
  );
  const ids = deux.steps.map((x) => x.id);

  // Lot 23 : le compte ouvert dans l'app accompagne le message. Un autre compte que celui de l'extension ne
  // reçoit qu'un code : ni titre, ni vignette, ni image, et l'onglet de la capture ne lui est pas montré
  const MOI = '00000000-0000-0000-0000-0000000000aa';
  const AUTRE = '99999999-9999-4999-8999-999999999999';
  const meme = await live({ user: MOI });
  ok(
    meme?.state === 'recording' && meme.steps.length === 2 && !!meme.steps[0].thumb,
    `même compte dans l’app et l’extension : la capture est montrée (${meme?.state ?? JSON.stringify(meme)}, ${meme?.steps?.length} étapes)`,
  );
  const refus = [
    await live({ user: AUTRE }),
    await dire(app, { type: 'fd:live-image', v: 1, id: ids[0], user: AUTRE }),
    await dire(app, { type: 'fd:live-focus', v: 1, user: AUTRE }),
  ];
  ok(
    refus.every((r) => JSON.stringify(r) === '{"ok":false,"error":"account"}'),
    `autre compte dans l’app : rien d’autre qu’un code, pour les trois messages (${JSON.stringify(refus)})`,
  );
  const malforme = await live({ user: 'moi' });
  ok(
    malforme?.ok === false && malforme.error === 'schema',
    `compte mal formé : refus (${JSON.stringify(malforme)})`,
  );
  const deja = await live({ have: [ids[0]] });
  ok(
    deja.steps.length === 2 && deja.steps[0].thumb === undefined && !!deja.steps[1].thumb,
    'une étape que l’app a déjà revient sans vignette, l’autre avec',
  );
  const autre = await live({ demoId: '99999999-9999-4999-8999-999999999999' });
  ok(autre?.state === 'none', `éditeur d’une autre démo : none (${JSON.stringify(autre)})`);
  ok((await live({ demoId: DEMO }))?.state === 'recording', 'éditeur de cette démo : il reçoit la capture');

  // 4. Pause, image en grand
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:pause' }));
  await until(async () => (await status()).paused, 5000);
  ok((await live())?.state === 'paused', 'pause : paused');
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:pause' }));
  await until(async () => !(await status()).paused, 5000);
  const grande = await dire(app, { type: 'fd:live-image', v: 1, id: ids[1] });
  const tg = grande?.image ? await taille(grande.image) : null;
  ok(
    grande?.ok === true && !!tg && tg.w > 320 && tg.w <= 1280 && grande.image.length <= 1000000,
    `fd:live-image : l’étape en grand (${JSON.stringify(tg)}, ${grande?.image?.length} caractères)`,
  );
  const inconnue = await dire(app, {
    type: 'fd:live-image',
    v: 1,
    id: '99999999-9999-4999-8999-999999999999',
  });
  ok(inconnue?.ok === false, `fd:live-image d’une étape inconnue : refus (${JSON.stringify(inconnue)})`);

  // 5. « Terminer » : vérification
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#rail .rv-thumb');
  const verif = await live();
  ok(
    verif?.state === 'review' && verif.demoId === DEMO && verif.steps.map((x) => x.id).join() === ids.join(),
    `« Terminer » : review, même démo, mêmes étapes (${verif?.state})`,
  );
  await app.bringToFront();
  const devant = await dire(app, { type: 'fd:live-focus', v: 1 });
  const actif = await popup.evaluate(
    async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.url ?? '',
  );
  ok(
    devant?.ok === true && actif.includes('/review.html'),
    `fd:live-focus : la vérification passe devant (${actif.split('/').pop()})`,
  );

  // 6. Envoi coupé, puis repris (base jouée par le test)
  const base = { demos: [], steps: [] };
  let coupure = 2;
  const json = (route, statusCode, body) =>
    route.fulfill({
      status: statusCode,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(body),
    });
  await ctx.route('**/rest/v1/demos**', (route) => {
    const req = route.request();
    if (req.method() !== 'POST') return route.continue();
    const b = req.postDataJSON();
    if (base.demos.some((d) => d.id === b.id))
      return json(route, 409, { code: '23505', message: 'duplicate key' });
    base.demos.push(b);
    return json(route, 201, { id: b.id });
  });
  await ctx.route('**/rest/v1/steps**', (route) => {
    const req = route.request();
    const parmi = /[?&]id=in\.\(([^)]*)\)/.exec(decodeURIComponent(req.url()))?.[1];
    if (req.method() === 'GET' && parmi !== undefined) {
      const l = parmi.split(',').map((x) => x.replace(/"/g, ''));
      return json(
        route,
        200,
        base.steps.filter((x) => l.includes(x.id)).map((x) => ({ id: x.id })),
      );
    }
    if (req.method() !== 'POST') return route.continue();
    if (--coupure === 0) return route.abort('internetdisconnected');
    base.steps.push(req.postDataJSON());
    return json(route, 201, null);
  });
  await review.click('#send');
  await review.waitForSelector('#send-err:not([hidden])', { timeout: 20000 });
  const coupe = await live();
  ok(
    coupe?.state === 'stopped' && coupe.done === 1 && coupe.demoId === DEMO && coupe.steps.length === 2,
    `envoi coupé : stopped, 1 étape arrivée sur 2 (${JSON.stringify({ state: coupe?.state, done: coupe?.done })})`,
  );
  const parti = review.waitForURL(/#\/demos\/[^/]+\/edit/, { timeout: 30000 }).then(
    () => true,
    () => false,
  );
  await review.click('#send');
  await parti;
  const fini = await live();
  ok(
    fini?.state === 'sent' &&
      fini.demoId === DEMO &&
      fini.done === 2 &&
      fini.steps.map((x) => x.id).join() === ids.join() &&
      fini.steps.every((x) => x.thumb === undefined),
    `envoi repris : sent, même démo, mêmes étapes (${JSON.stringify({ state: fini?.state, done: fini?.done })})`,
  );
  ok(
    base.demos.length === 1 &&
      base.demos[0].id === DEMO &&
      base.steps
        .map((x) => x.id)
        .sort()
        .join() === [...ids].sort().join(),
    'la démo et les étapes créées portent les identifiants annoncés pendant la capture',
  );

  // 8. Copie HTML : étapes sans vignette, identifiant fixé à la copie
  await ctx.unroute('**/rest/v1/demos**');
  await ctx.unroute('**/rest/v1/steps**');
  const page2 = await ctx.newPage();
  await page2.goto(`${SITE}/catalogue`);
  const tab2 = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` })).pop().id, SITE);
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Catalogue HTML',
        tabId: a.tab2,
        mode: 'html',
      });
    },
    { WS, tab2 },
  );
  await page2.bringToFront();
  await until(async () => ((await status()).steps ?? 0) >= 1, 20000);
  const html = await live();
  ok(
    html?.state === 'recording' &&
      html.mode === 'html' &&
      UUID.test(html.demoId) &&
      html.demoId !== DEMO &&
      html.steps.length === 1 &&
      UUID.test(html.steps[0].id) &&
      html.steps[0].thumb === undefined &&
      html.steps[0].title.length > 0,
    `copie HTML : une étape avec son identifiant et son nom, sans vignette (${JSON.stringify(html?.steps)})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
