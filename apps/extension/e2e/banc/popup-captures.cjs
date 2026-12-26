/**
 * Banc de rangement : le popup dans 29 états, en clair et en sombre. Pour chaque état, une image et la
 * structure de la page (HTML et élément qui a le focus). Sert à prouver qu'un rangement du code ne change rien :
 * lancer avant, lancer après, comparer avec popup-compare.cjs. Hors CI (durée, bruit de rendu des images).
 * Usage : node e2e/banc/popup-captures.cjs DOSSIER   (build WXT_E2E=1, faux Supabase lancé ; le dossier reste
 * hors du dépôt).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const OUT = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const ext = path.resolve(__dirname, '../../.output/chrome-mv3');
const WS = '11111111-1111-1111-1111-111111111111';
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// Compte rendu par le faux serveur (partagé avec les autres essais : remis au compte de départ à la fin)
const COMPTE_A = { id: '00000000-0000-0000-0000-0000000000aa', email: 'a@b.c' };
const compte = (u) => fetch('http://localhost:54400/__user', { method: 'POST', body: JSON.stringify(u) });
// Espaces rendus par le faux serveur (remis à ceux de départ à la fin)
const espaces = (l) => fetch('http://localhost:54400/__members', { method: 'POST', body: JSON.stringify(l) });
const DOUZE = [
  'Acme',
  'Agence Lumière et Compagnie, communication digitale',
  'Formation interne',
  'Support client niveau 2 (Europe, Moyen-Orient et Afrique)',
  ...Array.from({ length: 8 }, (_, i) => `Espace ${i + 5}`),
].map((name, i) => ({
  id: i ? `${String(i + 1).padStart(8, '0')}-1111-1111-1111-111111111111` : WS,
  name,
  role: i === 2 ? 'viewer' : 'owner',
  count: [1, 3, 12, 140][i % 4],
}));
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head><body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1><button id="a" style="font-size:18px;padding:10px">Trier</button></body></html>',
  );
});
(async () => {
  await new Promise((r) => site.listen(54477, r));
  const SITE = `http://localhost:${site.address().port}`;
  for (const theme of ['light', 'dark']) {
    const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-shots-')), {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      viewport: { width: 400, height: 640 },
      args: [
        `--disable-extensions-except=${ext}`,
        `--load-extension=${ext}`,
        '--disable-gpu',
        '--disable-lcd-text',
        '--force-color-profile=srgb',
        '--font-render-hinting=none',
        '--disable-skia-runtime-opts',
      ],
    });
    let [sw] = ctx.serviceWorkers();
    if (!sw) sw = await ctx.waitForEvent('serviceworker');
    const extId = sw.url().split('/')[2];
    const page = await ctx.newPage();
    await page.goto(`${SITE}/catalogue`);
    const popup = await ctx.newPage();
    let n = 0;
    const shot = async (nom) => {
      await popup.mouse.move(399, 639);
      await pause(900);
      n += 1;
      await popup.screenshot({
        path: `${OUT}/${theme}-${String(n).padStart(2, '0')}-${nom}.png`,
        fullPage: true,
        animations: 'disabled',
        caret: 'hide',
      });
      // Structure de la page et élément qui a le focus : comparés à l'identique
      const dom = await popup.evaluate(
        () =>
          `<!-- focus: ${document.activeElement?.id || document.activeElement?.tagName} -->\n` +
          document.documentElement.outerHTML,
      );
      fs.writeFileSync(`${OUT}/${theme}-${String(n).padStart(2, '0')}-${nom}.html`, dom);
    };
    const ouvrir = async (q = '', actif = true) => {
      // « actif » : l'onglet du site est l'onglet actif vu par le popup (sinon c'est le popup lui-même)
      if (actif) await page.bringToFront();
      await popup.goto(`chrome-extension://${extId}/popup.html${q}`);
      await popup.evaluate((t) => chrome.storage.local.set({ 'fd.appearance': t }), theme);
      await popup.reload();
      await pause(900);
    };
    // Connexion
    await ouvrir('?connect=0');
    await shot('connexion');
    await ouvrir('');
    await shot('connexion-avec-tutoclick');
    await popup.click('button[form=login]');
    await shot('connexion-champ-vide');
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    // Popup rouvert : un seul chargement des espaces (juste après la connexion, deux se chevauchent)
    await ouvrir('');
    await shot('accueil');
    // Page impossible à capturer : le popup est lui-même l'onglet actif
    await popup.bringToFront();
    await popup.reload();
    await pause(1200);
    await shot('accueil-page-impossible');
    // Vidéo interrompue dont rien n'a pu être retrouvé : le popup le dit une fois (bandeau d'avertissement)
    await popup.evaluate(() => chrome.storage.local.set({ 'fd.videoLost': true }));
    await ouvrir('');
    await shot('accueil-video-perdue');
    await ouvrir('');
    await popup.click('#more');
    await shot('menu');
    await popup.keyboard.press('Escape');
    for (const m of ['clicks', 'html', 'video', 'sandbox']) {
      await popup.click(`#modes [data-mode="${m}"]`);
      await shot(`mode-${m}`);
      if (m === 'html') {
        await popup.click('#mv-start');
        await shot('mode-html-avertissement');
      }
      await popup.click('#mv-back');
    }
    await popup.click('#dest-change');
    await shot('destination-nouvelle');
    await popup.click('#dest-kind [data-value="append"]');
    await shot('destination-ajout');
    await popup.fill('#demo-q', 'fact');
    await shot('destination-recherche');
    await popup.click('#dest-kind [data-value="new"]');
    await popup.click('#dest-back');
    await popup.click('#settings-btn');
    await shot('reglages');
    await popup.click('#settings-back');
    // Capture en cours
    const tabId = await popup.evaluate(
      async (u) => (await chrome.tabs.query({ url: `${u}/*` })).pop().id,
      SITE,
    );
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Catalogue',
          tabId: a.tabId,
        }),
      { WS, tabId },
    );
    await page.bringToFront();
    await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
    await pause(800);
    await page.locator('#a').click({ delay: 120 });
    await pause(2500);
    await popup.reload();
    await popup.waitForSelector('#recording:not([hidden])');
    await shot('capture-en-cours');
    await popup.click('#pause');
    await pause(500);
    await shot('capture-en-pause');
    await popup.click('#pause');
    await popup.click('#cancel');
    await shot('capture-annuler');
    await popup.click('#cancel-no');
    await popup.click('#more');
    await popup.click('#logout');
    await shot('capture-deconnexion');
    await popup.click('#logout-no');
    // Capture gardée, pas envoyée : date fixée pour une image stable
    const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
    await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review = await reviewP;
    await review.waitForSelector('#rail .rv-thumb');
    await review.close();
    await popup.evaluate(async () => {
      const d = (await chrome.storage.local.get('fd.draft'))['fd.draft'];
      if (d)
        await chrome.storage.local.set({ 'fd.draft': { ...d, at: new Date(2026, 11, 24, 9, 5).getTime() } });
    });
    await ouvrir('');
    await popup.waitForSelector('#unsent:not([hidden])');
    await shot('capture-non-envoyee');
    // La même capture vue par un autre compte : ni titre, ni nombre d'étapes, « Supprimer » seul (sécurité S1)
    await popup.click('#more');
    await popup.click('#logout');
    await popup.waitForSelector('#login:not([hidden])');
    await compte({ id: '99999999-9999-4999-8999-999999999999', email: 'b@acme.example' });
    await popup.fill('#email', 'b@acme.example');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await ouvrir('');
    await popup.waitForSelector('#unsent:not([hidden])');
    await shot('capture-autre-compte');
    await popup.click('#unsent-delete');
    await shot('capture-autre-compte-supprimer');
    await popup.click('#unsent-keep');
    await popup.click('#more');
    await popup.click('#logout');
    await popup.waitForSelector('#login:not([hidden])');
    await compte(COMPTE_A);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await ouvrir('');
    await popup.waitForSelector('#unsent:not([hidden])');
    await popup.click('#unsent-delete');
    await shot('capture-non-envoyee-supprimer');
    await popup.click('#unsent-yes');
    await pause(2500);
    await shot('accueil-apres-suppression');
    await popup.click('#more');
    await popup.click('#logout');
    await popup.waitForSelector('#login:not([hidden])');
    await shot('apres-deconnexion');
    // Douze espaces, dont des noms longs (A2, A3) : ligne « Espace : … » de l'accueil, menu dont la liste défile
    await espaces(DOUZE);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
    await pause(1500);
    await shot('accueil-12-espaces');
    await popup.click('#ws-line');
    await pause(400);
    await shot('menu-12-espaces');
    await popup.locator('#ws-items [data-ws]').nth(3).click();
    await pause(1200);
    await shot('accueil-espace-nom-long');
    await espaces(null);
    await ctx.close();
  }
  site.close();
  console.log('captures :', fs.readdirSync(OUT).length);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() =>
    compte(COMPTE_A)
      .then(() => espaces(null))
      .catch(() => undefined)
      .then(() => process.exit(process.exitCode ?? 0)),
  );
