/**
 * Banc de recette UX : « page quittée avant la fin de sa copie » (docs/ux/specs/extension-page-non-copiee.md), en
 * clair et en sombre. Deux images par thème : la carte d'alerte de la barre, à l'arrivée sur la page suivante, et
 * l'écran de vérification (bilan, étape qui suit le manque, « Pourquoi ? » ouvert). Site fictif servi par le banc.
 * Hors CI : ce sont des images à regarder. Le même parcours est contrôlé par e2e/html-attente-donnees.e2e.cjs.
 * Usage : node e2e/banc/page-non-copiee-captures.cjs DOSSIER   (build WXT_E2E=1, faux Supabase lancé ; le dossier
 * reste hors du dépôt).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const OUT = process.argv[2];
if (!OUT) throw new Error('Usage : node e2e/banc/page-non-copiee-captures.cjs DOSSIER');
fs.mkdirSync(OUT, { recursive: true });
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const WS = '11111111-1111-1111-1111-111111111111';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const page = (titre, corps) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre}</title></head><body style="font-family:sans-serif;padding:24px"><h1>${titre}</h1>${corps}</body></html>`;
const site = require('http').createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  // Image lente : la page « Galerie » est longue à copier, l'auteur la quitte avant la fin
  if (u.pathname === '/img-lente.png')
    return setTimeout(() => {
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(
        Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          'base64',
        ),
      );
    }, 4000);
  res.writeHead(200, { 'content-type': 'text/html' });
  if (u.pathname === '/galerie')
    return res.end(
      page(
        'Galerie',
        '<p>Photos du séminaire.</p><a id="vers-sortie" href="/sortie">Sortie</a><img src="/img-lente.png" alt="" width="40" height="40">',
      ),
    );
  if (u.pathname === '/sortie') return res.end(page('Sortie', '<p id="sortie">À bientôt.</p>'));
  res.end(page('Accueil', '<p>Bienvenue.</p><a id="vers-galerie" href="/galerie">Galerie</a>'));
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  await fetch('http://localhost:54400/__html-capture', {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  for (const theme of ['light', 'dark']) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-shots-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      colorScheme: theme,
      viewport: { width: 1280, height: 800 },
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const tab = await ctx.newPage();
    await tab.goto(`${SITE}/`);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    await popup.evaluate((t) => chrome.storage.local.set({ 'fd.appearance': t }), theme);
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
          title: 'Visite',
          tabId: a.tabId,
          mode: 'html',
        });
      },
      { WS, tabId },
    );
    await tab.bringToFront();
    const pages = async () =>
      (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }))).steps ?? 0;
    const attendre = async (n) => {
      const fin = Date.now() + 30000;
      while (Date.now() < fin && (await pages()) < n) await pause(200);
    };
    await attendre(1);
    // L'auteur quitte « Galerie » avant la fin de sa copie
    await tab.click('#vers-galerie', { noWaitAfter: true });
    await tab.locator('#vers-sortie').waitFor();
    await pause(500);
    await tab.click('#vers-sortie', { noWaitAfter: true });
    await tab.locator('#sortie').waitFor();
    await tab.waitForFunction(
      () =>
        [...document.querySelectorAll('[data-fd-ui]')].some((h) =>
          /pas été copiée/.test(h.shadowRoot?.querySelector('.card:not([hidden])')?.textContent ?? ''),
        ),
      null,
      { timeout: 20000 },
    );
    await pause(600);
    await tab.screenshot({ path: `${OUT}/${theme}-1-barre-page-non-copiee.png` });
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.setViewportSize({ width: 1440, height: 900 });
    await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
    await review.getByRole('button', { name: 'Voir : Pages copiées' }).click();
    await review.locator('button.wy[data-key^="why:page:"]').last().click();
    await pause(600);
    await review.screenshot({ path: `${OUT}/${theme}-2-verification-page-manquante.png`, fullPage: true });
    await ctx.close();
  }
  site.close();
  console.log('captures :', fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
