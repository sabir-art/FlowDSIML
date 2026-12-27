/**
 * r081 (retours du propriétaire du 16/12) : les vidéos d'une page capturée en HTML deviennent une image fixe
 * dans la copie, jamais la vidéo entière, et plus un cadre vide. Faux Supabase (mock-supabase.cjs, page /videos) :
 *  - vidéo avec affiche : l'affiche, intégrée (data:) ;
 *  - vidéo d'un autre site, sans affiche, à l'écran : sa zone découpée dans une capture de l'onglet ;
 *  - vidéo hors champ, sans affiche : retirée comme avant (rien de lisible) ;
 *  - aucune balise <video> dans la copie ; l'image garde la taille de la vidéo et son nom (alt).
 * Usage : comme html.e2e.cjs.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const WS = '11111111-1111-1111-1111-111111111111';
const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
(async () => {
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('http://localhost:54400/videos');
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
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  await page.bringToFront();
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Vidéos',
        tabId: a.tabId,
        mode: 'html',
      }),
    { tabId, WS },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  let n = 0;
  for (let i = 0; i < 60 && n < 1; i++) {
    n = (await status()).steps;
    await page.waitForTimeout(250);
  }
  ok(n >= 1, 'page aux vidéos capturée');
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('section.grp');
  const html = await review.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () => res(g.result[0]?.html ?? '');
        };
      }),
  );
  const imgs = await review.evaluate((h) => {
    const d = new DOMParser().parseFromString(h, 'text/html');
    return {
      videos: d.querySelectorAll('video').length,
      frames: [...d.querySelectorAll('img[data-fd-video]')].map((i) => ({
        data: i.getAttribute('src')?.startsWith('data:image/') ?? false,
        w: i.getAttribute('width'),
        h: i.getAttribute('height'),
        alt: i.getAttribute('alt'),
      })),
    };
  }, html);
  console.log('#', JSON.stringify(imgs));
  ok(imgs.videos === 0, 'aucune vidéo dans la copie');
  ok(
    imgs.frames.length === 2 && imgs.frames.every((f) => f.data && f.w === '320' && f.h === '180'),
    'deux images fixes (affiche, zone à l’écran) intégrées, à la taille de la vidéo ; la vidéo hors champ est retirée',
  );
  ok(imgs.frames[1]?.alt === 'Avant après', 'l’image garde le nom de la vidéo (alt)');
  // La zone découpée est bien celle de la vidéo à l'écran (fond rouge #c33 de la page de test)
  const px = await review.evaluate(async (h) => {
    const d = new DOMParser().parseFromString(h, 'text/html');
    const src = d.querySelectorAll('img[data-fd-video]')[1]?.getAttribute('src');
    if (!src) return null;
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    return [...g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3);
  }, html);
  ok(
    !!px && px[0] > 150 && px[1] < 90 && px[2] < 90,
    `image découpée : la zone de la vidéo (${JSON.stringify(px)})`,
  );
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
