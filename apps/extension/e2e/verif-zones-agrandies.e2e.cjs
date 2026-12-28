/**
 * 0.4.33 : zones de l'écran de vérification des captures.
 *  1. Page immobile : deux adresses e-mail sur deux lignes qui se touchent font UNE zone, une seule ligne dans la
 *     liste avec les deux extraits ; rien n'est dit « agrandi ».
 *  2. Page qui défile pendant la capture : chaque zone couvre toutes les places de sa donnée ; la liste le dit
 *     (« Zone agrandie : la page bougeait pendant la capture. ») et « Réduire la zone » la ramène à la place de la
 *     donnée ; « Rétablir la zone agrandie » revient à la zone de départ.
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
let SITE = '';
const ext = path.resolve(__dirname, '../.output/chrome-mv3');
const PAGE = (bouge) =>
  '<html lang="fr"><head><meta charset="utf-8"><title>Annuaire</title></head>' +
  '<body style="font-family:sans-serif;padding:24px;margin:0"><h1>Annuaire</h1>' +
  '<p><button id="a" style="font-size:18px;padding:10px">Trier</button></p>' +
  '<p>Tél. 06 12 34 56 78</p>' +
  // Deux adresses sur deux lignes serrées : leurs boîtes se touchent
  '<p style="line-height:1;margin-top:40px">camille.martin@exemple.example<br>paul.durand@exemple.example</p>' +
  '<div style="height:1600px"></div>' +
  (bouge
    ? `<script>addEventListener('pointerdown', () => { let n = 0; const f = () => { scrollBy(0, 6); if (n++ < 12) requestAnimationFrame(f); }; requestAnimationFrame(f); }, true);</script>`
    : '') +
  '</body></html>';
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE(req.url.startsWith('/bouge')));
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

/** Une capture d'un clic, jusqu'à l'écran de vérification. */
async function verifier(bouge) {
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
  await page.goto(`${SITE}/${bouge ? 'bouge' : 'fixe'}`);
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
    (a) =>
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Catalogue', tabId: a.tabId }),
    { WS, tabId },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  const n = (await status()).steps;
  await page.mouse.click(60, 110, { delay: 80 });
  ok(
    await until(async () => (await status()).steps > n, 10000),
    `${bouge ? 'page qui défile' : 'page immobile'} : étape capturée`,
  );
  await page.waitForTimeout(600);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForSelector('#state.is-done');
  await review.waitForSelector('#stage .rv-zone');
  const lire = () =>
    review.evaluate(() => {
      const texte = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
      const stage = document.getElementById('stage').getBoundingClientRect();
      return {
        lignes: [...document.querySelectorAll('#zones .rv-row')].map((r) => ({
          type: r.dataset.type,
          extrait: texte(r.querySelector('.rv-row__excerpt')),
          agrandie: texte(r.querySelector('.rv-row__grown')),
          bouton: texte(r.querySelector('[data-resize]')),
          nom: (r.querySelector('[data-resize]')?.getAttribute('aria-label') ?? '').replace(/\s+/g, ' '),
        })),
        zones: [...document.querySelectorAll('#stage .rv-zone')].map((z) => {
          const b = z.getBoundingClientRect();
          return {
            y: (b.top - stage.top) / stage.height,
            h: b.height / stage.height,
            dedans: b.top >= stage.top - 1 && b.bottom <= stage.bottom + 1,
          };
        }),
      };
    });
  const vu = await lire();
  let reduite = null;
  let retablie = null;
  if (bouge) {
    const i = vu.lignes.findIndex((l) => l.type === 'phone');
    await review.locator('#zones .rv-row[data-type=phone] [data-resize]').click();
    await review.waitForTimeout(200);
    reduite = { ...(await lire()), i };
    await review.locator('#zones .rv-row[data-type=phone] [data-resize]').click();
    await review.waitForTimeout(200);
    retablie = await lire();
  }
  await ctx.close();
  return { vu, reduite, retablie };
}

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  // ===== Page immobile : zones qui se touchent réunies =====
  const f = await verifier(false);
  const mails = f.vu.lignes.filter((l) => l.type === 'email');
  ok(
    f.vu.lignes.length === 2 && mails.length === 1 && mails[0].extrait.split(' · ').length === 2,
    `deux adresses qui se touchent : une seule zone, les deux extraits sur sa ligne (${JSON.stringify(f.vu.lignes.map((l) => [l.type, l.extrait]))})`,
  );
  ok(
    f.vu.lignes.every((l) => l.agrandie === '' && l.bouton === ''),
    'page immobile : aucune zone n’est dite agrandie, aucun bouton pour la réduire',
  );
  // ===== Page qui défile pendant la capture =====
  const b = await verifier(true);
  const tel = b.vu.lignes.findIndex((l) => l.type === 'phone');
  ok(
    b.vu.lignes.length === 2 &&
      b.vu.lignes.every(
        (l) =>
          l.agrandie === 'Zone agrandie : la page bougeait pendant la capture.' &&
          l.bouton === 'Réduire la zone',
      ) &&
      b.vu.lignes[tel]?.nom === 'Réduire la zone : Téléphone',
    `page qui défile : chaque zone est dite agrandie et peut être réduite (${JSON.stringify(b.vu.lignes.map((l) => [l.type, l.agrandie, l.nom]))})`,
  );
  ok(
    b.vu.zones[tel].h > f.vu.zones[f.vu.lignes.findIndex((l) => l.type === 'phone')].h * 1.5 &&
      b.vu.zones.every((z) => z.dedans),
    `page qui défile : la zone du téléphone est plus haute que sur la page immobile (${b.vu.zones[tel].h.toFixed(3)} contre ${f.vu.zones[f.vu.lignes.findIndex((l) => l.type === 'phone')].h.toFixed(3)})`,
  );
  const r = b.reduite;
  ok(
    r.zones[tel].h < b.vu.zones[tel].h * 0.7 &&
      r.zones[tel].y >= b.vu.zones[tel].y - 0.001 &&
      r.zones[tel].y + r.zones[tel].h <= b.vu.zones[tel].y + b.vu.zones[tel].h + 0.001 &&
      r.lignes[tel].bouton === 'Rétablir la zone agrandie' &&
      r.lignes[tel].agrandie !== '',
    `« Réduire la zone » : la zone est ramenée à la place de la donnée, à l’intérieur de la zone agrandie (${r.zones[tel].h.toFixed(3)} contre ${b.vu.zones[tel].h.toFixed(3)} ; bouton « ${r.lignes[tel].bouton} »)`,
  );
  ok(
    Math.abs(b.retablie.zones[tel].h - b.vu.zones[tel].h) < 0.001 &&
      Math.abs(b.retablie.zones[tel].y - b.vu.zones[tel].y) < 0.001 &&
      b.retablie.lignes[tel].bouton === 'Réduire la zone',
    '« Rétablir la zone agrandie » : la zone retrouve sa taille de départ',
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
