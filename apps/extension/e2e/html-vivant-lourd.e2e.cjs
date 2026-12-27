/**
 * Page trop lourde pour garder sa version rejouée (0.4.31). Essai du 27/12 sur une vraie application : son
 * document vivant pesait 15,8 Mo pour une limite de 10 Mo ; l'enregistrement était abandonné sans rien dire et la
 * page partait en copie fixe. La vérification le dit maintenant, sans alarme.
 *  1. page légère : enregistrement vivant gardé, aucune ligne ;
 *  2. page au-delà de la limite (abaissée par le réglage d'essai `fd.e2e.liveMax`) : pas d'enregistrement vivant,
 *     et la vérification dit « 1 page est trop lourde pour être rejouée… » ; l'envoi n'est pas bloqué, la page part
 *     en copie fixe.
 * Le test sert lui-même son site. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const page = (
  lourde,
) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${lourde ? 'Page lourde' : 'Page légère'}</title>
${lourde ? '<link rel="stylesheet" href="/lourd.css">' : ''}</head>
<body><h1>${lourde ? 'Page lourde' : 'Page légère'}</h1><p>ExempleCRM, logiciel fictif.</p>
${lourde ? '' : '<p><a id="suite" href="/b">Page suivante</a></p>'}
<script>document.body.dataset.pret = '1';</script></body></html>`;
// Feuille de style de 4 ko : écrite en entier dans le document vivant de la page /b
const CSS = Array.from(
  { length: 80 },
  (_, i) => `.regle-${i}{margin:${i}px;padding:${i}px;color:#123456}`,
).join('\n');
const site = require('http').createServer((req, res) => {
  if (req.url.startsWith('/lourd.css')) {
    res.writeHead(200, { 'content-type': 'text/css' });
    return res.end(CSS);
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(page(req.url.startsWith('/b')));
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
  await page.goto(`${SITE}/a`);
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
  // Limite abaissée pour l'essai : le document vivant de la page /b (une feuille de style de plus) la dépasse
  await popup.evaluate(() => chrome.storage.session.set({ 'fd.e2e.liveMax': 2500 }));
  const tabId = await popup.evaluate(
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
    page.url(),
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Poids',
        tabId: a.tabId,
        mode: 'html',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  const etapes = async () =>
    (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' })))?.steps ?? 0;
  const attendre = async (n, ms = 15000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if ((await etapes()) >= n) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  };
  ok(await attendre(1), 'page légère copiée');
  await page.waitForTimeout(900);
  await page.click('#suite', { delay: 100 });
  ok(await attendre(2), 'page lourde copiée');
  const gardees = await popup.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () =>
            res(
              g.result
                .sort((a, b) => a.order - b.order)
                .map((p) => ({
                  vivant: !!p.live,
                  lourd: p.liveHeavy === true,
                  taille: p.live?.html.length ?? null,
                })),
            );
        };
      }),
  );
  ok(
    gardees.length === 2 && gardees[0].vivant && !gardees[0].lourd && !gardees[1].vivant && gardees[1].lourd,
    `la page légère garde son enregistrement vivant, la page lourde non, et c’est noté (${JSON.stringify(gardees)})`,
  );
  const debut = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.waitForTimeout(800);
  const vu = await review.evaluate(() => ({
    ligne: (document.querySelector('#live-heavy')?.hidden
      ? ''
      : (document.querySelector('#live-heavy')?.textContent ?? '')
    )
      .replace(/\s+/g, ' ')
      .trim(),
    role: document.querySelector('#live-heavy')?.getAttribute('role'),
    icone: !!document.querySelector('#live-heavy svg'),
    envoi: !document.querySelector('#send').disabled,
  }));
  ok(
    vu.ligne ===
      '1 page est trop lourde pour être rejouée (plus de 10 Mo) : elle s’affichera telle qu’à la capture. Ses étapes restent cliquables.' &&
      vu.icone &&
      vu.role !== 'alert',
    `vérification : la ligne le dit, sans ton d’alerte (${vu.ligne})`,
  );
  ok(vu.envoi, 'vérification : l’envoi n’est pas bloqué');
  await review.click('#send');
  const fin = Date.now() + 40000;
  let recus = [];
  while (Date.now() < fin) {
    const log = (await (await fetch('http://localhost:54400/__log')).json()).slice(debut);
    recus = log.filter((l) => l.u.startsWith('/functions/v1/html-ingest'));
    if (
      recus.filter((l) => l.html).length >= 2 &&
      log.filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps')).length >= 2
    )
      break;
    await new Promise((r) => setTimeout(r, 300));
  }
  await new Promise((r) => setTimeout(r, 2000));
  recus = (await (await fetch('http://localhost:54400/__log')).json())
    .slice(debut)
    .filter((l) => l.u.startsWith('/functions/v1/html-ingest'));
  ok(
    recus.filter((l) => l.html).length === 2 && recus.filter((l) => l.live).length === 1,
    `envoi : deux copies fixes, un seul enregistrement vivant (${recus.filter((l) => l.html).length} copies, ${recus.filter((l) => l.live).length} vivant)`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
