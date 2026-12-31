/**
 * Banc de recette UX (VR-10c) : les trois confirmations de l'écran « Vérifier avant l'envoi » d'une capture HTML,
 * au gabarit MODAL-01, en clair et en sombre : garder les valeurs d'une colonne, garder un lien externe, supprimer
 * la capture. Site fictif servi par le banc (noms et adresses en « .example »).
 * Hors CI : ce sont des images à regarder. Le gabarit est contrôlé par e2e/html-colonne.e2e.cjs.
 * Usage : node e2e/banc/confirmations-html-captures.cjs DOSSIER   (build WXT_E2E=1, faux Supabase lancé ; le dossier
 * reste hors du dépôt).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const OUT = process.argv[2];
if (!OUT) throw new Error('Usage : node e2e/banc/confirmations-html-captures.cjs DOSSIER');
fs.mkdirSync(OUT, { recursive: true });
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const WS = '11111111-1111-1111-1111-111111111111';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const PRENOMS = ['Camille', 'Inès', 'Hugo', 'Léa', 'Nora'];
const NOMS = ['Durand', 'Martin', 'Bernard', 'Petit', 'Moreau'];
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Clients</title></head><body style="font-family:sans-serif;padding:24px"><h1>Clients</h1>
    <p><a href="https://aide.atelier.example/guide">Guide en ligne</a></p>
    <table><thead><tr><th>Nom</th><th>Ville</th></tr></thead><tbody>${PRENOMS.flatMap((p) =>
      NOMS.map((n) => `<tr><td>${p} ${n}</td><td>Lyon</td></tr>`),
    ).join('')}</tbody></table></body></html>`,
  );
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
    const tab = await ctx.newPage();
    await tab.goto(`${SITE}/`);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${sw.url().split('/')[2]}/popup.html`);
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
          title: 'Clients',
          tabId: a.tabId,
          mode: 'html',
        });
      },
      { WS, tabId },
    );
    await tab.bringToFront();
    const fin = Date.now() + 30000;
    while (
      Date.now() < fin &&
      ((await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }))).steps ?? 0) < 1
    )
      await pause(200);
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.setViewportSize({ width: 1280, height: 800 });
    await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
    const photo = async (nom) => {
      await review.locator('#dlg[open]').waitFor();
      await pause(500);
      await review.screenshot({ path: `${OUT}/${theme}-${nom}.png` });
      await review.keyboard.press('Escape');
      await pause(300);
    };
    // 1. Garder toutes les valeurs d'une colonne
    await review.getByRole('button', { name: 'Voir : Données personnelles remplacées' }).click();
    await review.getByRole('button', { name: /^Tout garder : 25 valeurs de la colonne « Nom »/ }).click();
    await photo('1-garder-colonne');
    // 2. Garder un lien externe
    // Depuis la 0.4.26, cette carte est repliée derrière « Détails techniques »
    await review.getByRole('button', { name: 'Détails techniques' }).click();
    await review.getByRole('button', { name: 'Voir : Liens vers d’autres sites' }).click();
    await review
      .getByRole('button', { name: /^Garder : / })
      .last()
      .click();
    await photo('2-garder-lien');
    // 3. Supprimer la capture
    await review.click('#delete');
    await photo('3-supprimer-capture');
    await ctx.close();
  }
  site.close();
  console.log('captures :', fs.readdirSync(OUT).filter((f) => f.endsWith('.png')).length);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
