/**
 * Lot 18 (vrais sites, L21) : défilement des zones internes. La copie HTML ne gardait pas la position d'une
 * zone défilée à l'intérieur de la page : la grille d'un agenda repartait de minuit, un tableur de sa
 * première ligne. L'extension note la position dans `data-fd-scroll="<haut>,<gauche>"` ; le lecteur la
 * repose à l'ouverture (packages/player-core).
 *  1. Zone défilée vers le bas ou vers la droite : attribut présent, entiers sans espace (« 480,0 »).
 *  2. Zone immobile, `html` et `body` (page elle-même défilée) : aucun attribut.
 *  3. Zone de droite à gauche : la gauche négative est écrite 0 ; sans défilement vertical, rien.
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
const lignes = (n) =>
  Array.from({ length: n }, (_, i) => `<p style="height:40px;margin:0">${i} h</p>`).join('');
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Agenda de la semaine</title>
<style>body{font-family:sans-serif;margin:0;padding:16px} .zone{height:200px;width:400px;overflow:auto;border:1px solid #99c;margin:8px 0}
.large{width:2400px;white-space:nowrap}</style></head>
<body><h1>Agenda de la semaine</h1>
<div id="grille" class="zone">${lignes(48)}</div>
<div id="bande" class="zone" style="height:60px"><div class="large">Lundi · Mardi · Mercredi · Jeudi · Vendredi</div></div>
<div id="fixe" class="zone">${lignes(48)}</div>
<div id="arabe" class="zone" dir="rtl" style="height:60px"><div class="large">نص طويل</div></div>
<div id="arabe-bas" class="zone" dir="rtl"><div class="large">نص طويل</div>${lignes(20)}</div>
<div style="height:1500px"></div>
<script>
  document.getElementById('grille').scrollTop = 480;
  document.getElementById('bande').scrollLeft = 130;
  document.getElementById('arabe').scrollLeft = -90;
  document.getElementById('arabe-bas').scrollLeft = -90;
  document.getElementById('arabe-bas').scrollTop = 60;
  window.scrollTo(0, 300);
</script></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE);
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
  await page.goto(`${SITE}/agenda`);
  await page.waitForFunction(() => document.getElementById('grille').scrollTop === 480);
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
        title: 'Agenda',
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
          g.onsuccess = () => res(g.result.sort((a, b) => a.order - b.order).map((p) => p.html));
        };
      }),
  );
  await ctx.close();
  const html = pages[0] ?? '';
  const attr = (id) => {
    const m = new RegExp(`<div[^>]*\\bid="${id}"[^>]*>`).exec(html);
    return m ? (/data-fd-scroll="([^"]*)"/.exec(m[0])?.[1] ?? null) : 'absent';
  };
  ok(attr('grille') === '480,0', `grille défilée vers le bas : data-fd-scroll="480,0" (${attr('grille')})`);
  ok(attr('bande') === '0,130', `bande défilée vers la droite : data-fd-scroll="0,130" (${attr('bande')})`);
  ok(attr('fixe') === null, `zone immobile : aucun attribut (${attr('fixe')})`);
  const racines = /<(?:html|body)\b[^>]*data-fd-scroll/i.test(html);
  ok(!racines, 'html et body ne portent jamais l’attribut, même quand la page est défilée');
  ok(attr('arabe') === null, `droite à gauche sans défilement vertical : aucun attribut (${attr('arabe')})`);
  ok(attr('arabe-bas') === '60,0', `droite à gauche : gauche négative écrite 0 (${attr('arabe-bas')})`);
  const tous = [...html.matchAll(/data-fd-scroll="([^"]*)"/g)].map((m) => m[1]);
  ok(
    tous.length === 3 && tous.every((v) => /^\d{1,7},\d{1,7}$/.test(v)),
    `trois attributs en tout, au format convenu (${JSON.stringify(tous)})`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
