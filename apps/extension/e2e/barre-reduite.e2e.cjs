/**
 * Lot 15 (spec UX P6) : bouton « Réduire » de la barre de capture. La barre et sa carte couvrent le bas de la
 * page : sur un site dont l'action est en bas (pied de formulaire, pagination), on la réduit en pastille.
 *  1. « Réduire la barre » est le dernier bouton de la barre ; un clic la remplace par une pastille de 44 px
 *     en bas à droite, à 16 px des bords (point d'enregistrement et compteur), sans créer d'étape.
 *  2. La capture continue : 3 clics dans la page, le compteur de la pastille monte de 3 ; la carte de
 *     l'étape s'affiche au-dessus de la pastille, dans la fenêtre.
 *  3. Au changement de page, la barre reste réduite.
 *  4. Au clavier : la pastille reçoit le focus, Entrée rouvre la barre entière, à sa place.
 *  5. À 360 px de large, la pastille tient dans le coin.
 *  6. L'état réduit est oublié à la capture suivante.
 *  7. En capture HTML, même bouton : la carte d'information se range au-dessus de la pastille.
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
  const b = req.url.startsWith('/suite');
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    `<html lang="fr"><head><meta charset="utf-8"><title>${b ? 'Suite' : 'Formulaire'}</title></head>` +
      `<body style="font-family:sans-serif;margin:0;padding:24px;min-height:100vh;box-sizing:border-box;display:flex;flex-direction:column">` +
      `<h1>${b ? 'Suite' : 'Formulaire'}</h1>` +
      '<p><button id="a" style="font-size:18px;padding:10px">Ajouter</button> <button id="b" style="font-size:18px;padding:10px">Modifier</button> <button id="c" style="font-size:18px;padding:10px">Trier</button></p>' +
      // L'action principale du site est en bas de la fenêtre, sous la barre de capture
      '<p style="margin-top:auto;text-align:center"><a id="suivant" href="/suite" style="font-size:18px">Étape suivante</a></p>' +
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
  await page.goto(`${SITE}/formulaire`);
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
  const start = () =>
    popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Barre réduite',
          tabId: a.tabId,
        }),
      { WS, tabId },
    );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  /** État de la barre : visible ou réduite, place de la pastille et de la carte, focus. */
  const vue = () =>
    page.evaluate(() => {
      const h = [...document.querySelectorAll('[data-fd-ui]')].find((x) =>
        x.shadowRoot?.querySelector('.bar'),
      );
      const r = h?.shadowRoot;
      if (!r) return null;
      const box = (el) => {
        if (!el || el.hidden) return null;
        const b = el.getBoundingClientRect();
        return b.width ? { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height } : null;
      };
      const bar = r.querySelector('.bar');
      const puck = r.querySelector('.puck');
      const boutons = [...bar.querySelectorAll(':scope > button')];
      return {
        vw: innerWidth,
        vh: innerHeight,
        bar: box(bar),
        puck: box(puck),
        carte: box(r.querySelector('.card')),
        dernier: boutons[boutons.length - 1]?.getAttribute('aria-label') ?? '',
        icone: !!r.querySelector('.min svg'),
        nom: puck?.getAttribute('aria-label') ?? '',
        compte: r.querySelector('.puck .pn')?.textContent ?? '',
        point: !!r.querySelector('.puck .dot'),
        focus: r.activeElement?.className ?? '',
      };
    });
  const dans = (sel) =>
    page.evaluate((q) => {
      const h = [...document.querySelectorAll('[data-fd-ui]')].find((x) =>
        x.shadowRoot?.querySelector('.bar'),
      );
      h.shadowRoot.querySelector(q).click();
    }, sel);

  await start();
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await until(async () => !!(await vue())?.bar, 8000);
  await page.waitForTimeout(600);

  // 1. Réduire
  let v = await vue();
  ok(
    v.dernier === 'Réduire la barre' && v.icone && !v.puck,
    `« Réduire la barre » est le dernier bouton de la barre, avec son chevron (« ${v.dernier} »)`,
  );
  const centre = (v.bar.l + v.bar.r) / 2;
  const avant = (await status()).steps;
  await page.locator('[data-fd-ui] .min').click({ delay: 120 });
  await page.waitForTimeout(700);
  v = await vue();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/barre-reduite-pastille.png` });
  ok(
    !v.bar &&
      !!v.puck &&
      Math.round(v.puck.w) === 44 &&
      Math.round(v.puck.h) === 44 &&
      Math.round(v.vw - v.puck.r) === 16 &&
      Math.round(v.vh - v.puck.b) === 16,
    `la barre devient une pastille de 44 px en bas à droite, à 16 px des bords (${JSON.stringify(v.puck)})`,
  );
  ok(
    v.point && /^Capture en cours, .+\. Afficher la barre$/.test(v.nom),
    `pastille : point d’enregistrement et nom accessible (« ${v.nom} »)`,
  );
  ok((await status()).steps === avant, 'le clic sur « Réduire » ne crée pas d’étape');

  // 2. La capture continue
  for (const id of ['#a', '#b', '#c']) {
    const n = (await status()).steps;
    await page.locator(id).click({ delay: 120 });
    await until(async () => (await status()).steps > n, 8000);
    if (id === '#a') {
      await until(async () => !!(await vue()).carte, 3000);
      const c = await vue();
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/barre-reduite-carte.png` });
      ok(
        !!c.carte && c.carte.b <= c.puck.t && c.carte.r <= c.vw && c.carte.l >= 0 && c.carte.w <= 320,
        `la carte de l’étape s’affiche au-dessus de la pastille, en plus petit, dans la fenêtre (${JSON.stringify(c.carte)})`,
      );
    }
    await page.waitForTimeout(500);
  }
  v = await vue();
  ok(
    (await status()).steps === avant + 3 && v.compte === String(avant + 3) && /3 étapes/.test(v.nom),
    `3 clics dans la page : le compteur de la pastille monte de 3 (« ${v.compte} », « ${v.nom} »)`,
  );
  const n3 = (await status()).steps;
  await dans('.puck');
  await page.waitForTimeout(500);
  ok(
    (await status()).steps === n3 && !!(await vue()).bar,
    'un clic sur la pastille rouvre la barre et n’est pas capturé',
  );
  await page.locator('[data-fd-ui] .min').click({ delay: 120 });
  await page.waitForTimeout(400);

  // 3. Changement de page
  await page.waitForTimeout(2600);
  await page.locator('#suivant').click({ delay: 120, noWaitAfter: true });
  await page.waitForURL(/\/suite/);
  await until(async () => !!(await vue().catch(() => null))?.puck, 8000);
  v = await vue();
  ok(!v.bar && !!v.puck, 'au changement de page, la barre reste réduite');

  // 4. Clavier
  await page.waitForTimeout(800);
  await page.locator('[data-fd-ui] .puck').focus();
  v = await vue();
  const pris = /puck/.test(v.focus);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  v = await vue();
  ok(
    pris && !!v.bar && !v.puck && Math.abs((v.bar.l + v.bar.r) / 2 - centre) < 2 && /min/.test(v.focus),
    `au clavier : la pastille prend le focus, Entrée rouvre la barre entière à sa place (${JSON.stringify(v.bar)}, focus « ${v.focus} »)`,
  );

  // 5. Fenêtre étroite
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(500);
  await dans('.min');
  await page.waitForTimeout(500);
  v = await vue();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/barre-reduite-360.png` });
  ok(
    !!v.puck && v.puck.l >= 360 - 16 - 44 - 1 && v.puck.r <= 360 - 15 && v.puck.t >= 640 - 16 - 44 - 1,
    `à 360 px de large, la pastille tient dans le coin (${JSON.stringify(v.puck)})`,
  );

  // 6. Oublié à la capture suivante
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(800);
  await start();
  await page.bringToFront();
  await until(async () => !!(await vue().catch(() => null))?.bar, 8000);
  v = await vue();
  ok(!!v?.bar && !v.puck, 'l’état réduit est oublié à la capture suivante : la barre est entière');
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));

  // 7. Même bouton en capture HTML : la bulle d'information se range au-dessus de la pastille
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  await page.waitForTimeout(800);
  await popup.evaluate(
    async (a) => {
      await chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true });
      return chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Barre réduite',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  await until(async () => ((await status()).steps ?? 0) >= 1, 15000);
  await until(async () => !!(await vue().catch(() => null))?.bar, 8000);
  await page.waitForTimeout(3500);
  await dans('.min');
  await page.waitForTimeout(400);
  // Un clic sans effet : la carte « Ce clic n'a rien changé » s'affiche
  await page.locator('#a').click({ delay: 120 });
  const carteHtml = await until(async () => !!(await vue()).carte, 6000);
  v = await vue();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/barre-reduite-html.png` });
  ok(
    carteHtml && !v.bar && !!v.puck && v.carte.b <= v.puck.t && v.carte.r <= v.vw && v.carte.l >= 0,
    `capture HTML réduite : la carte d’information s’affiche au-dessus de la pastille, dans la fenêtre (${JSON.stringify(v.carte)}, « ${v.nom} »)`,
  );
  // CB-02 : dans la carte réduite, le bouton qui empêcherait le titre de tenir passe sous le texte, à gauche
  const detail = () =>
    page.evaluate(() => {
      const r = [...document.querySelectorAll('[data-fd-ui]')].find((x) =>
        x.shadowRoot?.querySelector('.bar'),
      ).shadowRoot;
      const c = r.querySelector('.card');
      const t = r.querySelector('.toast');
      const b = (e) => e.getBoundingClientRect();
      const titre = c.querySelector('b');
      const range = document.createRange();
      range.selectNodeContents(titre);
      return {
        carte: !c.hidden,
        bulle: !!t && !t.hidden,
        lignesTitre: Math.round(
          range.getBoundingClientRect().height / parseFloat(getComputedStyle(titre).lineHeight),
        ),
        boutonSous: b(c.querySelector('button.undo')).top >= b(c.querySelector('.tx')).bottom - 1,
        boutonGauche: Math.round(b(c.querySelector('button.undo')).left - b(c).left),
      };
    });
  let d = await detail();
  ok(
    d.carte && d.lignesTitre === 1 && d.boutonSous && d.boutonGauche <= 12,
    `CB-02, barre réduite : le titre tient sur une ligne, le bouton est sous le texte, à gauche (${JSON.stringify(d)})`,
  );
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));

  // CB-01 : une seule carte ou bulle à la fois. La carte « Ce clic n'a rien changé » arrive pendant que la bulle
  // « Prête » (3 s) est encore là : la bulle s'en va
  await page.waitForTimeout(800);
  await popup.evaluate(
    async (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Une seule carte',
        tabId: a.tabId,
        mode: 'html',
      }),
    { WS, tabId },
  );
  await page.bringToFront();
  await until(async () => ((await status()).steps ?? 0) >= 1, 15000);
  const prete = await until(async () => (await detail().catch(() => null))?.bulle === true, 5000);
  await page.locator('#a').click({ delay: 120 });
  const vue1 = await until(async () => (await detail()).carte, 6000);
  d = await detail();
  ok(
    prete && vue1 && d.carte && !d.bulle,
    `CB-01 : la carte remplace la bulle « Prête », jamais les deux ensemble (${JSON.stringify({ prete, ...d })})`,
  );
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
