/**
 * Revue de sécurité, S7 : le stockage local de l'extension (session du compte, captures en attente) est fermé
 * aux scripts placés dans les pages. La barre de capture demande ses préférences au service, par message, dans
 * une liste fermée. Contre le faux Supabase, pendant une vraie capture.
 *  1. depuis un script de contenu : le stockage local ne se lit plus, la session n'y est donc plus lisible ;
 *  2. par message : une clé hors liste (session, capture, plan d'envoi) n'est ni lue ni écrite ;
 *  3. une préférence en lecture seule ne s'écrit pas ; une valeur mal formée est remise en forme avant d'être rangée ;
 *  4. la barre marche toujours : elle garde le cadre choisi, le relit à la page suivante, et suit l'apparence
 *     changée dans le popup.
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
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    `<html lang="fr"><head><meta charset="utf-8"><title>Catalogue ${req.url}</title></head>` +
      '<body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> <a id="suite" href="/suite">Page suivante</a></p>' +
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
  const tabId = await popup.evaluate(
    async (u) => (await chrome.tabs.query({ url: `${u}/*` })).pop().id,
    SITE,
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Catalogue', tabId: a.tabId }),
    { WS, tabId },
  );
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  const local = () => popup.evaluate(() => chrome.storage.local.get(null));
  /** Code lancé dans le monde isolé de la page : le contexte d'un script de contenu de l'extension. */
  const dansLaPage = (func, arg) =>
    popup.evaluate(
      async (a) => {
        const [r] = await chrome.scripting.executeScript({
          target: { tabId: a.tabId },
          world: 'ISOLATED',
          func: new Function('arg', `return (${a.src})(arg)`),
          args: [a.arg ?? null],
        });
        return r?.result ?? null;
      },
      { tabId, src: func.toString(), arg },
    );

  // 1. Le stockage local ne se lit plus depuis la page
  const session = Object.keys(await local()).filter((k) => k.startsWith('sb-'));
  const lu = await dansLaPage(async () => {
    try {
      const tout = await chrome.storage.local.get(null);
      return { cles: Object.keys(tout), jeton: Object.keys(tout).some((k) => k.startsWith('sb-')) };
    } catch (e) {
      return { refus: String(e.message ?? e).slice(0, 80) };
    }
  });
  ok(
    session.length === 1 && !!lu?.refus && !lu.jeton,
    `script de contenu : le stockage local est fermé, la session n’y est pas lisible (${JSON.stringify(lu)})`,
  );
  const ecrit = await dansLaPage(async () => {
    try {
      await chrome.storage.local.set({ 'fd.review': { title: 'forcé' } });
      return 'écrit';
    } catch (e) {
      return 'refus';
    }
  });
  ok(ecrit === 'refus', `script de contenu : il n’écrit pas non plus dans le stockage local (${ecrit})`);

  // 2. Par message : rien hors de la liste
  const demande = (m) =>
    dansLaPage(
      (msg) =>
        chrome.runtime.sendMessage(msg).then(
          (x) => (x === undefined ? null : x),
          () => 'erreur',
        ),
      m,
    );
  const hors = [];
  for (const key of [session[0], 'fd.review', 'fd.sendPlan', 'fd.captureOwner', 'fd.draft'])
    hors.push(await demande({ type: 'fd:pref-get', key }));
  ok(
    hors.every((r) => r === null),
    `message : une clé hors liste (session, capture, plan, propriétaire) n’est pas lue (${JSON.stringify(hors)})`,
  );
  const avant = JSON.stringify((await local())['fd.draft'] ?? null);
  const forces = [
    await demande({
      type: 'fd:pref-set',
      key: 'fd.draft',
      value: { kind: 'clicks', target: { title: 'forcé' } },
    }),
    await demande({ type: 'fd:pref-set', key: session[0], value: 'x' }),
    await demande({ type: 'fd:pref-set', key: 'fd.htmlKind', value: 'sandbox' }),
  ];
  const apres = await local();
  ok(
    forces.every((r) => r === null) &&
      JSON.stringify(apres['fd.draft'] ?? null) === avant &&
      apres[session[0]] !== 'x' &&
      apres['fd.htmlKind'] !== 'sandbox',
    `message : une clé hors liste ou en lecture seule n’est pas écrite (${JSON.stringify(forces)})`,
  );

  // 3. Valeur mal formée : remise en forme avant d'être rangée
  await demande({
    type: 'fd:pref-set',
    key: 'fd.frameState',
    value: { mode: 'zone', zone: { left: 10, top: 20, width: 300, height: 200, x: '<script>' }, autre: 1 },
  });
  const cadre = (await local())['fd.frameState'];
  const z = cadre?.zone ?? {};
  ok(
    cadre?.mode === 'zone' &&
      Object.keys(cadre).sort().join() === 'mode,zone' &&
      Object.keys(z).sort().join() === 'height,left,top,width' &&
      z.left === 10 &&
      z.top === 20 &&
      z.width === 300 &&
      z.height === 200,
    `message : le cadre est rangé remis en forme, sans champ en trop (${JSON.stringify(cadre)})`,
  );
  await demande({ type: 'fd:pref-set', key: 'fd.frameState', value: { mode: 'page' } });

  // 4. La barre marche toujours
  const theme = () => page.evaluate(() => document.querySelector('[data-fd-ui]')?.getAttribute('data-theme'));
  await popup.evaluate(() => chrome.storage.local.set({ 'fd.appearance': 'dark' }));
  const sombre = await until(async () => (await theme()) === 'dark', 5000);
  ok(sombre, `barre : elle suit l’apparence changée dans le popup (${await theme()})`);
  // Cadre « Élément » choisi dans la barre : gardé par le service, relu à la page suivante
  const choisir = (mode) =>
    page.evaluate((m) => {
      const root = document.querySelector('[data-fd-ui]').shadowRoot;
      const b = [...root.querySelectorAll('[role=radio]')].find(
        (x) => x.dataset.mode === m || x.textContent.trim() === 'Élément',
      );
      b?.click();
      return !!b;
    }, mode);
  const trouve = await choisir('element');
  const garde = await until(async () => (await local())['fd.frameState']?.mode === 'element', 5000);
  ok(
    trouve && garde,
    `barre : le cadre choisi est gardé (${JSON.stringify((await local())['fd.frameState'])})`,
  );
  await page.click('#suite');
  await page.waitForURL(/\/suite/);
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  const relu = await until(
    () =>
      page.evaluate(() => {
        const root = document.querySelector('[data-fd-ui]')?.shadowRoot;
        const on =
          root &&
          [...root.querySelectorAll('[role=radio]')].find((x) => x.getAttribute('aria-checked') === 'true');
        return !!on && (on.dataset.mode === 'element' || on.textContent.trim() === 'Élément');
      }),
    8000,
  );
  ok(relu, 'barre : à la page suivante, elle relit le cadre « Élément » et l’apparence');
  ok(
    (await theme()) === 'dark',
    `barre : à la page suivante, l’apparence sombre est relue (${await theme()})`,
  );

  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
