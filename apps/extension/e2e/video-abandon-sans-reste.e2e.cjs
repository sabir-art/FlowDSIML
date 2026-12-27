/**
 * Vidéo abandonnée : rien ne reste. Pendant un enregistrement, les morceaux sont gardés au fil de l'eau pour
 * survivre à une fermeture du navigateur (lib/videoDraft.ts). À l'abandon (« Annuler », ou démarrage qui
 * n'aboutit pas), ces morceaux doivent être effacés AVANT que l'enregistreur soit fermé : sinon le popup
 * propose ensuite « Une capture n'a pas été envoyée » pour une vidéo que la personne a abandonnée.
 * Le défaut dépendait d'une fraction de seconde : le test ralentit l'effacement (disque lent) pour le rendre
 * certain, et rejoue le parcours trois fois.
 *  1. Enregistrement de quelques secondes, puis abandon : aucun morceau gardé, aucune carte dans le popup.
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
const FOIS = 3;
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
};

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  try {
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const page = await ctx.newPage();
    await page.goto('http://localhost:54400/page');
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
    await popup.waitForSelector('#login:not([hidden]), #setup:not([hidden])');
    if (await popup.locator('#login').isVisible()) {
      await popup
        .locator('#login-other:visible')
        .click({ timeout: 3000 })
        .catch(() => undefined);
      await popup.fill('#email', 'a@b.c');
      await popup.fill('#password', 'x');
      await popup.click('button[form=login]');
    }
    await popup.waitForSelector('#setup:not([hidden])');
    const tabId = await popup.evaluate(
      async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
    );
    const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
    /** Morceaux et état gardés au fil de l'eau (base de l'extension). */
    const gardes = () =>
      popup.evaluate(
        () =>
          new Promise((res) => {
            const req = indexedDB.open('fd-video-draft');
            req.onerror = () => res({ morceaux: -1, etat: -1 });
            req.onsuccess = () => {
              const db = req.result;
              if (!db.objectStoreNames.contains('chunks')) return (db.close(), res({ morceaux: 0, etat: 0 }));
              const t = db.transaction(['chunks', 'state']);
              const a = t.objectStore('chunks').count();
              const b = t.objectStore('state').count();
              t.oncomplete = () => {
                db.close();
                res({ morceaux: a.result, etat: b.result });
              };
            };
          }),
      );

    const restes = [];
    let enregistres = 0;
    for (let i = 0; i < FOIS; i++) {
      await page.bringToFront();
      await popup.evaluate(
        (a) =>
          chrome.runtime.sendMessage({
            type: 'fd:start',
            workspaceId: a.WS,
            title: 'Abandon',
            tabId: a.tabId,
            mode: 'video',
            streamId: 'fd-e2e-faux-flux',
            // Disque lent : l'effacement des morceaux prend 400 ms
            slowClear: 400,
          }),
        { WS, tabId },
      );
      await until(async () => {
        const s = await status();
        return s.recording && !s.countdown;
      }, 15000);
      // Assez longtemps pour que des morceaux et leur état soient rangés
      if (await until(async () => (await gardes()).etat === 1, 8000)) enregistres++;
      await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
      // Tout de suite après la réponse : l'abandon a fini son ménage
      const apres = await gardes();
      await popup.reload();
      await popup.waitForSelector('#setup:not([hidden])');
      await popup.waitForTimeout(700);
      restes.push({
        ...apres,
        carte: await popup.locator('#unsent').isVisible(),
        modes: await popup.locator('#modes .mode[data-mode="clicks"]').isVisible(),
      });
    }
    ok(
      enregistres === FOIS,
      `${FOIS} enregistrements lancés, morceaux gardés pendant chacun (${enregistres})`,
    );
    ok(
      restes.every((r) => r.morceaux === 0 && r.etat === 0),
      `abandon : plus aucun morceau gardé, à chaque fois (${JSON.stringify(restes.map((r) => [r.morceaux, r.etat]))})`,
    );
    ok(
      restes.every((r) => !r.carte && r.modes),
      `popup rouvert après l’abandon : pas de carte « capture non envoyée », le choix du mode est là (${JSON.stringify(restes.map((r) => [r.carte, r.modes]))})`,
    );
  } finally {
    await ctx.close();
  }
})();
