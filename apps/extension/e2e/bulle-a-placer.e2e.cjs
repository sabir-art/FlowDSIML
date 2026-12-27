/**
 * « Bulle à placer », captures d'écran (0.4.30, spec docs/ux/specs/bulle-a-placer-0430.md §1 et §2). Une bulle
 * n'est jamais posée sur un élément que le visiteur ne voit pas : quand la cible du clic est cachée, l'étape et le
 * texte de la bulle sont gardés, sans position, et l'étape porte le marqueur accordé avec l'app
 * (`options.anchor = "missing"`, `options.anchorWhy`).
 *  1. témoin : clic sur un bouton visible, bulle posée comme toujours ;
 *  2. couverte : le centre du bouton est sous un bandeau (clic fait sur son bord visible) ;
 *  3. invisible : bouton transparent posé sur la page (opacité 0) ;
 *  4. hors de l'écran : bouton dont le centre déborde de la fenêtre ;
 *  5. témoin : entrée transparente posée sur un faux bouton visible (import de fichier habillé) : la bulle tombe sur
 *     le bouton que la personne voit, elle garde sa position.
 * Vérification : ligne d'information, pastille « Bulle à placer » et nom « Étape n, bulle à placer » sur les trois
 * vignettes ; l'envoi n'est pas bloqué. Envoi : marqueur sur les trois étapes, bulle au centre, sans position.
 * Le test sert lui-même son site. Usage : voir capture.e2e.cjs (build WXT_E2E=1, WXT_APP_URL sur le faux serveur).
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
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Tableau de bord</title>
<style>body{font:16px system-ui;margin:0;padding:24px;overflow-x:hidden}button{font:inherit;padding:10px 16px}
#bandeau{position:fixed;top:230px;left:120px;width:400px;height:80px;background:#234;color:#fff;padding:8px}
#couvert{position:absolute;top:240px;left:24px;width:320px;height:48px}
#fantome{position:absolute;top:400px;left:24px;opacity:0}#fantome button{width:200px;height:48px}
#bord{position:absolute;top:520px;left:calc(100vw - 90px);width:420px;height:48px}
#import{position:absolute;top:620px;left:24px;width:220px;height:48px}
#faux{position:absolute;inset:0;display:grid;place-items:center;background:#2456c7;color:#fff;border-radius:8px}
#fichier{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}</style></head>
<body><h1>Tableau de bord</h1><p>ExempleCRM, logiciel fictif.</p>
<p><button id="temoin">Créer un devis</button></p>
<button id="couvert">Exporter la liste</button><div id="bandeau">Bandeau d’information</div>
<div id="fantome"><button id="invisible">Importer</button></div>
<button id="bord">Paramètres avancés</button>
<div id="import"><span id="faux">Importer un fichier</span><button id="fichier" aria-label="Importer un fichier"></button></div></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(PAGE);
});

(async () => {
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
  await page.goto(`${SITE}/tableau`);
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
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
    page.url(),
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Tableau',
        tabId: a.tabId,
        mode: 'clicks',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  await page.locator('[data-fd-ui]').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(700);
  const etapes = async () =>
    (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' })))?.steps ?? 0;
  const clic = async (sel, n, position) => {
    await page.click(sel, { delay: 120, ...(position ? { position } : {}) });
    const fin = Date.now() + 15000;
    while (Date.now() < fin && (await etapes()) < n) await new Promise((r) => setTimeout(r, 150));
    await page.waitForTimeout(700);
  };
  await clic('#temoin', 1);
  await clic('#couvert', 2, { x: 12, y: 12 });
  await clic('#invisible', 3);
  await clic('#bord', 4, { x: 20, y: 20 });
  await clic('#fichier', 5);
  ok((await etapes()) === 5, `cinq clics, cinq étapes (${await etapes()})`);

  const debut = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'), { timeout: 20000 });
  await page.evaluate(() => document.querySelector('[data-fd-ui]').shadowRoot.querySelector('.fin').click());
  const review = await reviewP;
  await review.waitForSelector('#state.is-done');
  const vu = await review.evaluate(() => ({
    note: (document.querySelector('#anchor-note')?.hidden
      ? ''
      : (document.querySelector('#anchor-note')?.textContent ?? '')
    )
      .replace(/\s+/g, ' ')
      .trim(),
    role: document.querySelector('#anchor-note')?.getAttribute('role'),
    icone: !!document.querySelector('#anchor-note svg'),
    vignettes: [...document.querySelectorAll('#rail .rv-thumb')].map((b) => ({
      nom: b.getAttribute('aria-label'),
      pastille: (b.querySelector('.rv-thumb__pin')?.textContent ?? '').trim(),
      icone: !!b.querySelector('.rv-thumb__pin svg'),
    })),
    envoi:
      !document.querySelector('#send').disabled &&
      document.querySelector('#send').getAttribute('aria-disabled') !== 'true',
  }));
  ok(
    vu.note ===
      '3 étapes sans bulle placée : ce que vous avez cliqué était caché à l’écran. Vous placerez la bulle dans l’éditeur.' &&
      vu.icone &&
      vu.role !== 'alert',
    `vérification : ligne d’information, avec son icône, sans ton d’alerte (${vu.note})`,
  );
  ok(
    vu.vignettes.length === 5 &&
      !vu.vignettes[0].pastille &&
      vu.vignettes[0].nom === null &&
      !vu.vignettes[4].pastille &&
      vu.vignettes[4].nom === null &&
      vu.vignettes
        .slice(1, 4)
        .every(
          (v, i) => v.pastille === 'Bulle à placer' && v.icone && v.nom === `Étape ${i + 2}, bulle à placer`,
        ),
    `vérification : pastille « Bulle à placer » et nom accessible sur les trois vignettes, pas sur les deux témoins (${JSON.stringify(vu.vignettes)})`,
  );
  ok(vu.envoi, 'vérification : l’envoi n’est pas bloqué');
  await review.click('#send');
  const lire = async () => (await (await fetch('http://localhost:54400/__log')).json()).slice(debut);
  const fin = Date.now() + 30000;
  let log = [];
  while (Date.now() < fin) {
    log = await lire();
    if (log.filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/hotspots')).length >= 5) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const steps = log
    .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps'))
    .map((l) => JSON.parse(l.body))
    .sort((a, b) => a.position - b.position);
  const bulles = log
    .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/hotspots'))
    .map((l) => JSON.parse(l.body));
  const de = (s) => bulles.find((h) => h.step_id === s.id);
  const marques = steps.map((s) => [s.options?.anchor ?? null, s.options?.anchorWhy ?? null]);
  ok(
    steps.length === 5 &&
      JSON.stringify(marques) ===
        JSON.stringify([
          [null, null],
          ['missing', 'covered'],
          ['missing', 'hidden'],
          ['missing', 'offscreen'],
          [null, null],
        ]),
    `envoi : marqueur et raison sur les trois étapes, rien sur les deux témoins (${JSON.stringify(marques)})`,
  );
  const neutre = (h) => !!h && h.x === 0.5 && h.y === 0.5 && h.w === 0.02 && h.h === 0.02;
  ok(
    steps.length === 5 &&
      !neutre(de(steps[0])) &&
      !neutre(de(steps[4])) &&
      steps.slice(1, 4).every((s) => neutre(de(s))) &&
      steps.every((s) => (de(s)?.title ?? '').length > 0),
    `envoi : chaque étape garde sa bulle et son texte ; position neutre pour les trois, vraie position pour les deux témoins (${JSON.stringify(steps.map((s) => [de(s)?.title, de(s)?.x, de(s)?.y]))})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
