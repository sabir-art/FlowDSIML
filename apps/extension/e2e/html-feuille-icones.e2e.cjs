/**
 * Lot 16 (vrais sites, D18) : feuille de style qui référence des centaines d'icônes (sites de l'État au
 * design DSFR : 726 icônes et 20 polices). La copie HTML les relisait une à une : plus d'une minute sur
 * « Capture de la page… », et la première page n'arrivait jamais pendant l'essai.
 *  1. La page est copiée vite : les 240 icônes de la feuille et les 120 images de la page (100 ms chacune)
 *     sont lues de front.
 *  2. L'icône affichée par la page est bien rangée dans la copie.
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
const N = 240;
/** Images affichées par la page elle-même (lot 17 : elles étaient lues une à une, elles aussi). */
const IMAGES = 120;
const ATTENTE_MS = 100;
/** Lues une à une : 36 s en théorie, 17,6 s mesurées avant le correctif des images. Lues de front : 7 s. */
const LIMITE_MS = 13000;
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Démarches</title>
<link rel="stylesheet" href="/icones.css"></head>
<body style="font-family:sans-serif;padding:24px"><h1>Démarches</h1>
<p><span class="ico i-7" id="utilisee"></span> Carte d’identité</p><button id="suite">Suivant</button>
<p>${Array.from({ length: IMAGES }, (_, i) => `<img src="/images/${i}.svg" width="24" height="24" alt="">`).join('')}</p></body></html>`;
const CSS =
  '.ico{display:inline-block;width:24px;height:24px;background:#036}' +
  Array.from(
    { length: N },
    (_, i) => `.i-${i}{-webkit-mask-image:url(/icones/${i}.svg);mask-image:url(/icones/${i}.svg)}`,
  ).join('');
let demandes = 0;
const site = require('http').createServer((req, res) => {
  const m = /^\/(?:icones|images)\/(\d+)\.svg/.exec(req.url);
  if (m) {
    // Seule la relecture faite pour la copie (une demande de script) est lente ; l'affichage par la page ne l'est pas
    const pourLaCopie = req.headers['sec-fetch-dest'] !== 'image';
    if (pourLaCopie) demandes += 1;
    setTimeout(
      () => {
        res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
        res.end(
          `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><title>ICONE-${m[1]}</title><circle cx="12" cy="12" r="10"/></svg>`,
        );
      },
      pourLaCopie ? ATTENTE_MS : 0,
    );
    return;
  }
  const css = req.url.startsWith('/icones.css');
  res.writeHead(200, { 'content-type': css ? 'text/css' : 'text/html' });
  res.end(css ? CSS : PAGE);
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
  await page.goto(`${SITE}/demarches`);
  await page.locator('#utilisee').waitFor();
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
        title: 'Démarches',
        tabId: a.tabId,
        mode: 'html',
      });
    },
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const debut = Date.now();
  const fin = debut + 45000;
  while (Date.now() < fin && ((await status()).steps ?? 0) < 1) await new Promise((r) => setTimeout(r, 100));
  const duree = Date.now() - debut;
  ok(
    (await status()).steps >= 1 && duree < LIMITE_MS,
    `la page est copiée vite malgré ${N} icônes référencées et ${IMAGES} images (${(duree / 1000).toFixed(1)} s, limite ${LIMITE_MS / 1000} s ; une à une : ${((N + IMAGES) * ATTENTE_MS) / 1000} s ; ${demandes} lectures)`,
  );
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
          g.onsuccess = () => res(g.result.sort((a, b) => a.order - b.order).map((p) => p.html));
        };
      }),
  );
  await ctx.close();
  const rangee = [...(pages[0] ?? '').matchAll(/url\((?:&quot;|["']?)(data:image\/svg\+xml[^)"']+)/g)]
    .map((m) => m[1])
    .map((d) =>
      /;base64,/.test(d)
        ? atob(d.slice(d.indexOf(',') + 1))
        : decodeURIComponent(d.slice(d.indexOf(',') + 1)),
    );
  ok(
    rangee.some((t) => /ICONE-7</.test(t)),
    `l’icône affichée par la page est rangée dans la copie (${rangee.length} images rangées dans la feuille)`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
