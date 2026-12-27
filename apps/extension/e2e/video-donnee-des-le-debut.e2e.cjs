/**
 * Vidéo : une donnée personnelle déjà à l'écran quand l'enregistrement commence doit être suivie, pour être
 * floutée à la vérification. Défaut trouvé pendant le passage « tout va mal » : la page relève la position des
 * données dès le décompte « 3, 2, 1 », le service refusait ce relevé (l'enregistrement est en pause d'ici là)
 * et la page, croyant l'avoir transmis, ne le renvoyait jamais tant que rien ne bougeait. Sur une page fixe, la
 * donnée n'avait alors aucune ligne à la vérification : la vidéo partait sans flou, sans que rien ne le dise.
 * Même défaut après une pause (donnée relevée pendant la pause).
 *  1. Page fixe, donnée visible avant le début : à « Terminer », la vidéo gardée la suit dès le début.
 *  2. Donnée apparue pendant une pause : suivie dès la reprise.
 *  3. Avec « Masquer en direct » : la donnée est masquée dans la page ET suivie dès le début.
 *  4. Onglet passé en arrière-plan puis revenu : la donnée apparue entre-temps est suivie au retour.
 * Faux flux des tests, rien n'est envoyé. Le test sert lui-même son site (port libre choisi au lancement).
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
let SITE = '';
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      '<body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1>' +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p><p id="plus"></p></body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
};
/** Données suivies de la vidéo gardée : extrait, et moment de la première position relevée (ms). */
const suivies = (popup) =>
  popup.evaluate(
    () =>
      new Promise((res) => {
        const req = indexedDB.open('fd-video');
        req.onerror = () => res(null);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('video')) return (db.close(), res(null));
          const get = db.transaction('video').objectStore('video').get('current');
          get.onsuccess = () => {
            db.close();
            const v = get.result;
            res(
              v
                ? (v.masks ?? []).map((m) => ({
                    extrait: m.excerpt,
                    debut: m.frames.find((f) => f.rects.length)?.t ?? null,
                  }))
                : null,
            );
          };
        };
      }),
  );

/** `cas` : 'fixe', 'pause', 'direct' (« Masquer en direct » activé) ou 'arriere-plan'. */
async function jouer(cas) {
  const avecPause = cas === 'pause';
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
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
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
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Visite',
        tabId: a.tabId,
        mode: 'video',
        streamId: 'fd-e2e-faux-flux',
        liveMask: a.direct,
      }),
    { WS, tabId, direct: cas === 'direct' },
  );
  await page.bringToFront();
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  // Fin du décompte : l'enregistrement tourne ; la page ne bouge pas
  await until(async () => {
    const s = await status();
    return s.recording && !s.countdown;
  }, 15000);
  await page.waitForTimeout(3500);
  if (avecPause) {
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:pause' }));
    await page.waitForTimeout(600);
    // Une autre donnée apparaît pendant la pause, puis plus rien ne bouge
    await page.evaluate(() => {
      document.querySelector('#plus').textContent = 'Suivi : ines.durand@atelier.example';
    });
    await page.waitForTimeout(2500);
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:pause' }));
    await page.waitForTimeout(3500);
  }
  // « Masquer en direct » : la donnée est couverte dans la page elle-même pendant l'enregistrement
  const masquee =
    cas === 'direct' &&
    (await page.evaluate(
      () =>
        document.querySelectorAll('[data-fd-mask]').length +
          (globalThis.CSS?.highlights?.get('fd-mask')?.size ?? 0) >
        0,
    ));
  if (cas === 'arriere-plan') {
    // Un autre onglet passe devant ; une donnée apparaît dans l'onglet filmé ; puis on y revient
    await popup.bringToFront();
    await page.evaluate(() => {
      document.querySelector('#plus').textContent = 'Suivi : ines.durand@atelier.example';
    });
    await popup.waitForTimeout(2500);
    await page.bringToFront();
    await page.waitForTimeout(3000);
  }
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  await until(async () => (await suivies(popup)) !== null, 15000);
  const vues = (await suivies(popup)) ?? [];
  const dit = JSON.stringify(vues);
  if (cas === 'fixe')
    ok(
      vues.length === 1 && vues[0].debut !== null && vues[0].debut <= 1500,
      `1. page fixe : la donnée visible avant le début est suivie dès le début de la vidéo — vu : ${dit}`,
    );
  if (cas === 'pause')
    ok(
      vues.length === 2 && vues.every((v) => v.debut !== null),
      `2. la donnée apparue pendant une pause est suivie dès la reprise — vu : ${dit}`,
    );
  if (cas === 'direct')
    ok(
      masquee && vues.length === 1 && vues[0].debut !== null && vues[0].debut <= 1500,
      `3. « Masquer en direct » : masquée dans la page (${masquee}) et suivie dès le début — vu : ${dit}`,
    );
  if (cas === 'arriere-plan')
    ok(
      vues.length === 2 && vues.every((v) => v.debut !== null),
      `4. onglet en arrière-plan puis revenu : les deux données sont suivies — vu : ${dit}`,
    );
  await ctx.close();
}

site.listen(0, async () => {
  SITE = `http://localhost:${site.address().port}`;
  try {
    for (const cas of ['fixe', 'pause', 'direct', 'arriere-plan']) await jouer(cas);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
    setTimeout(() => process.exit(1), 2000);
  }
  site.close();
});
