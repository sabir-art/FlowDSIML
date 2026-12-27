/**
 * Lot 16 (vrais sites, D15) : images servies selon la provenance de la demande. Le serveur de tuiles d'une
 * carte (OpenStreetMap) répond par une image « accès bloqué » quand la demande ne dit pas de quelle page elle
 * vient. L'extension relisait les images depuis son service de fond, sans provenance : dans la copie HTML, la
 * carte entière était remplacée par des images « accès bloqué ».
 *  1. L'image rangée dans la copie est celle que le site affiche, pas l'image de refus.
 *  2. Une image que la page ne peut pas relire elle-même (serveur sans autorisation de lecture) reste copiée,
 *     par le service de fond, comme avant.
 * Le test sert son site (port libre choisi au lancement) et un serveur d'images sur un autre port libre.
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
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let IMAGES = '';
const svg = (texte, couleur) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="${couleur}"/><text x="20" y="130" font-size="28">${texte}</text></svg>`;
/** Serveur d'images : la vraie tuile si la demande vient de la page du site, sinon une image de refus (200). */
const images = require('http').createServer((req, res) => {
  const duSite = (req.headers.referer ?? '').startsWith(SITE);
  const ouverte = req.url.startsWith('/tuile');
  res.writeHead(200, {
    'content-type': 'image/svg+xml',
    'cache-control': 'no-store',
    // « /tuile » : lecture autorisée à tous (comme un serveur de tuiles) ; « /logo » : aucune autorisation
    ...(ouverte ? { 'access-control-allow-origin': '*' } : {}),
  });
  res.end(
    ouverte
      ? duSite
        ? svg('TUILE-VRAIE', '#9c6')
        : svg('ACCES-BLOQUE', '#e55')
      : svg('LOGO-PARTENAIRE', '#69c'),
  );
});
// Écrite à la demande : l'adresse du serveur d'images n'est connue qu'après son lancement
const PAGE =
  () => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Carte des agences</title></head>
<body style="font-family:sans-serif;padding:24px"><h1>Carte des agences</h1>
<p><img id="tuile" src="${IMAGES}/tuile/13/4093/2723.svg" width="256" height="256" alt="Carte">
<img id="logo" src="${IMAGES}/logo.svg" width="128" height="128" alt="Partenaire"></p>
<button id="suite">Voir la liste</button></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE());
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  await new Promise((r) => images.listen(0, r));
  IMAGES = `http://localhost:${images.address().port}`;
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
  await page.goto(`${SITE}/carte`);
  await page.locator('#tuile').waitFor();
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
        title: 'Carte',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const fin = Date.now() + 15000;
  while (Date.now() < fin && ((await status()).steps ?? 0) < 1) await new Promise((r) => setTimeout(r, 200));
  ok((await status()).steps >= 1, 'la page est copiée');
  await page.waitForTimeout(1500);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send', { timeout: 15000 });
  const pages = await review.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () =>
            res(
              g.result
                .sort((a, b) => a.order - b.order)
                .map((p) => {
                  // Images rangées dans la copie (data:), décodées pour lire leur texte
                  const lues = [...p.html.matchAll(/<img[^>]*\bid="(\w+)"[^>]*\bsrc="(data:[^"]+)"/g)].map(
                    (m) => {
                      const d = m[2];
                      const corps = d.slice(d.indexOf(',') + 1);
                      return [m[1], /;base64,/.test(d) ? atob(corps) : decodeURIComponent(corps)];
                    },
                  );
                  return {
                    images: Object.fromEntries(lues),
                    distantes: (p.html.match(/src="http:\/\/localhost:\d+\/(?:tuile|logo)/g) ?? []).length,
                  };
                }),
            );
        };
      }),
  );
  await ctx.close();
  const p = pages[0] ?? { images: {}, distantes: 0 };
  const court = (t) =>
    (t ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
  ok(
    /TUILE-VRAIE/.test(p.images.tuile ?? '') && !/ACCES-BLOQUE/.test(p.images.tuile ?? ''),
    `l’image rangée dans la copie est celle que le site affiche, pas l’image de refus (« ${court(p.images.tuile)} »)`,
  );
  ok(
    /LOGO-PARTENAIRE/.test(p.images.logo ?? ''),
    `une image que la page ne peut pas relire elle-même reste copiée par le service de fond (« ${court(p.images.logo)} »)`,
  );
  ok(p.distantes === 0, `aucune image ne reste à charger depuis le serveur d’images (${p.distantes})`);
  images.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
