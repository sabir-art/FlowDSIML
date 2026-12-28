/**
 * « Page interactive » : attente d'une copie qui dure (0.4.29, spec extension-spa-0428-retours, P1-2). Essai du
 * 27/12 : 6 à 38 s sous « Capture de la page… », sans durée ni moyen d'arrêter.
 *  1. Copie de quelques secondes : à la fin, « Page copiée. Vous pouvez cliquer. ».
 *  2. Après le premier seuil, le temps écoulé suit le titre, sans être annoncé (aria-hidden), et la consigne
 *     devient « Attendez la fin avant de cliquer. ».
 *  3. Après le second seuil : « C'est plus long que d'habitude sur ce site. » et « Annuler la copie de cette page » ;
 *     annuler rend la barre disponible, et la copie abandonnée n'ajoute pas d'étape ; « Ajouter cette page » est
 *     pris tout de suite, même si elle se termine encore.
 *  4. Rien de copié après le dernier seuil : « La page n'a pas pu être copiée. Réessayez, ou terminez et relancez en mode Captures d'écran. »
 *     avec « Réessayer », qui relance la copie.
 * Les seuils (3 s, 20 s, 60 s) sont raccourcis par le réglage d'essai `fd.e2e.waitTimes` (1 s, 3 s, 8 s). Le test
 * sert lui-même son site : une feuille de style que le serveur retient (une image lente ne retient plus la copie
 * depuis la 0.4.34). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
// Feuille de style d'un autre site (autre port) : la page l'obtient tout de suite ; quand la copie la redemande, le
// serveur la retient `d` millisecondes ; « lente » : 12 s tant que le test la retient. Une feuille de style, pas une
// image : depuis la 0.4.34, une image lente n'est attendue que 6 s, une feuille de style garde ses 15 s.
let retenir = true;
let STYLES = '';
const vues = new Set();
const styles = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const lente = u.searchParams.get('k') === 'lente';
  const premiere = !vues.has(req.url);
  vues.add(req.url);
  const d = premiere ? 0 : lente ? (retenir ? 12000 : 0) : Number(u.searchParams.get('d') ?? 0);
  setTimeout(() => {
    res.writeHead(200, {
      'content-type': 'text/css',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    });
    res.end('h1{letter-spacing:1px}');
  }, d);
});
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const lente = u.pathname === '/lente';
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${lente ? 'Page lente' : 'Page moyenne'}</title>
<link rel="stylesheet" href="${STYLES}/style.css?${lente ? 'k=lente' : 'd=2500'}"></head>
<body><h1>${lente ? 'Page lente' : 'Page moyenne'}</h1><p>ExempleCRM, logiciel fictif.</p>
${lente ? '' : '<p><a id="suite" href="/lente">Page suivante</a></p>'}</body></html>`);
});

(async () => {
  await new Promise((r) => styles.listen(0, r));
  STYLES = `http://localhost:${styles.address().port}`;
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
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
  await page.goto(`${SITE}/moyenne`, { waitUntil: 'domcontentloaded' });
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
  await popup.evaluate(() =>
    chrome.storage.session.set({ 'fd.e2e.waitTimes': { count: 1000, long: 3000, max: 8000 } }),
  );
  const tabId = await popup.evaluate(
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
    page.url(),
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Attente',
        tabId: a.tabId,
        mode: 'html',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  const etapes = async () =>
    (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' })))?.steps ?? 0;
  /** Ce que montre la barre : bulle (titre, compteur, lignes, bouton), carte, bouton « Ajouter cette page ». */
  const barre = () =>
    page.evaluate(() => {
      const r = document.querySelector('[data-fd-ui]')?.shadowRoot;
      if (!r) return null;
      const vu = (e) => !!e && !e.hidden && !e.closest('[hidden]') && e.getClientRects().length > 0;
      const t = r.querySelector('.toast');
      const n = t?.querySelector('.xn');
      const c = r.querySelector('.card');
      return {
        bulle: vu(t) ? t.innerText.replace(/\s+/g, ' ').trim() : '',
        compteur: vu(n) ? n.textContent.trim() : '',
        compteurTu: n?.getAttribute('aria-hidden') === 'true',
        long: vu(t?.querySelector('.xlong')),
        annuler: vu(t?.querySelector('.xcancel')),
        carte: vu(c) ? c.innerText.replace(/\s+/g, ' ').trim() : '',
        occupee: r.querySelector('.cap')?.getAttribute('aria-disabled') === 'true',
      };
    });
  const jusqua = async (f, ms = 20000) => {
    const fin = Date.now() + ms;
    let b = null;
    while (Date.now() < fin) {
      b = await barre().catch(() => null);
      if (b && f(b)) return b;
      await new Promise((r) => setTimeout(r, 100));
    }
    return b;
  };
  const dansLaBarre = (sel) =>
    page.evaluate((q) => document.querySelector('[data-fd-ui]').shadowRoot.querySelector(q).click(), sel);

  // 1 et 2. Copie de 2,5 s : compteur après 1 s, puis « Page copiée. Vous pouvez cliquer. »
  const c1 = await jusqua((b) => /^\d+\u00a0s\.$/.test(b.compteur));
  ok(
    !!c1 &&
      /Capture de la page…/.test(c1.bulle) &&
      /Attendez la fin avant de cliquer\.$/.test(c1.bulle) &&
      c1.compteurTu,
    `après le premier seuil : temps écoulé à côté du titre, jamais annoncé, consigne courte (${JSON.stringify(c1)})`,
  );
  const f1 = await jusqua((b) => /Page copiée/.test(b.bulle));
  ok(
    !!f1 && f1.bulle === 'Page copiée. Vous pouvez cliquer.' && (await etapes()) === 1,
    `fin d’une copie qui a duré : « Page copiée. Vous pouvez cliquer. », 1 étape (${f1?.bulle})`,
  );

  // 3. Page dont la copie dure 12 s : seconde ligne et « Annuler la copie de cette page » après 3 s
  // Un clic mène à la page suivante : elle est copiée à son arrivée
  await page.waitForTimeout(800);
  await page.click('#suite', { delay: 100 });
  const avant = await jusqua((b) => /Capture de la page…/.test(b.bulle) && !b.long);
  ok(!!avant && !avant.annuler, `avant le second seuil : pas de bouton d’annulation (${avant?.bulle})`);
  const l1 = await jusqua((b) => b.long && b.annuler);
  ok(
    !!l1 &&
      /C’est plus long que d’habitude sur ce site\./.test(l1.bulle) &&
      /Annuler la copie de cette page/.test(l1.bulle),
    `après le second seuil : « C’est plus long que d’habitude sur ce site. » et « Annuler la copie de cette page » (${l1?.bulle})`,
  );
  await dansLaBarre('.xcancel');
  const a1 = await jusqua((b) => !b.bulle && !b.occupee, 5000);
  ok(
    !!a1 && !a1.bulle && !a1.occupee,
    `annuler : la bulle part, la barre redevient disponible (${JSON.stringify(a1)})`,
  );
  // 4. « Ajouter cette page » pendant que la copie abandonnée se termine encore : la demande est prise tout de
  // suite ; la feuille de style étant toujours retenue, l'échec est dit après le dernier seuil, avec « Réessayer »
  await page.waitForTimeout(1500);
  await dansLaBarre('.cap');
  const p1 = await jusqua((b) => /Ajout de la page…/.test(b.bulle), 3000);
  ok(
    !!p1 && /Ajout de la page…/.test(p1.bulle) && p1.occupee,
    `« Ajouter cette page » est pris tout de suite (${p1?.bulle})`,
  );
  const e1 = await jusqua((b) => /n’a pas pu être copiée/.test(b.carte), 20000);
  ok(
    !!e1 &&
      /La page n’a pas pu être copiée\./.test(e1.carte) &&
      /Réessayez, ou terminez et relancez en mode Captures d’écran\./.test(e1.carte) &&
      /Réessayer/.test(e1.carte) &&
      !e1.occupee,
    `rien de copié après le dernier seuil : l’échec est dit, avec « Réessayer » (${e1?.carte})`,
  );
  retenir = false;
  await page.evaluate(() => {
    const r = document.querySelector('[data-fd-ui]').shadowRoot;
    [...r.querySelectorAll('.card button')].find((b) => /Réessayer/.test(b.textContent)).click();
  });
  // La copie abandonnée finit d'abord ; la nouvelle (feuille de style servie tout de suite, le serveur ne la retient plus) ajoute l'étape
  const fin = Date.now() + 60000;
  while (Date.now() < fin && (await etapes()) < 2) await new Promise((r) => setTimeout(r, 200));
  await page.waitForTimeout(3000);
  ok(
    (await etapes()) === 2,
    `« Réessayer » relance la copie, et les copies abandonnées n’ajoutent rien : 2 étapes (${await etapes()})`,
  );
  await ctx.close();
  site.close();
  styles.closeAllConnections?.();
  styles.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
