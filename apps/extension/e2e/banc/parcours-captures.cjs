/**
 * Banc de revue des parcours (UX, janvier 2027) : « créer une démo avec l'extension », dans l'ordre où une personne
 * le vit. Une image par écran vu, en clair, à taille réelle : popup non connecté, connexion, accueil, choix du mode,
 * barre et cartes pendant la capture, vérification (à l'ouverture, puis avec un masque ajouté à la main), envoi en
 * cours, « Démo envoyée » ; puis le même chemin en « Page interactive », pour la vérification et l'envoi seulement.
 * Site fictif servi par le banc (noms et adresses en « .example »). Hors CI : ce sont des images à regarder.
 * Usage : node e2e/banc/parcours-captures.cjs DOSSIER   (build WXT_E2E=1, faux Supabase lancé).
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
const MOCK = 'http://localhost:54400';

// ───────────────────────── Site fictif ─────────────────────────
const page1 = (titre, corps) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${titre} · ExempleCRM</title>
<style>body{font:16px system-ui,sans-serif;margin:0;color:#1d2433}header{padding:14px 28px;background:#1f3a5f;color:#fff;font-weight:600}
main{padding:28px;max-width:860px}button,a.bt{font:inherit;padding:10px 16px;border:1px solid #c5ccd8;border-radius:8px;background:#fff;color:inherit;text-decoration:none;display:inline-block;margin-right:8px}
button.pr{background:#1f3a5f;color:#fff;border-color:#1f3a5f}table{border-collapse:collapse;margin-top:20px;width:100%}td,th{border-bottom:1px solid #e3e7ee;padding:10px;text-align:left}</style></head>
<body><header>ExempleCRM</header><main><h1>${titre}</h1>${corps}</main></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  if (req.url.startsWith('/fiche'))
    return res.end(
      page1(
        'Fiche client',
        '<p>Contact : camille.martin@exemple.example</p><p><a class="bt" href="/clients">Retour aux clients</a></p>',
      ),
    );
  res.end(
    page1(
      'Clients',
      '<p><button id="nouveau" class="pr">Nouveau client</button><button id="filtrer">Filtrer</button><button id="exporter">Exporter</button></p>' +
        '<table><thead><tr><th>Société</th><th>Ville</th><th>Contact</th></tr></thead><tbody>' +
        '<tr><td>Atelier Dubois</td><td>Lyon</td><td>camille.martin@exemple.example</td></tr>' +
        '<tr><td>Garage Morel</td><td>Nantes</td><td>paul.durand@exemple.example</td></tr></tbody></table>' +
        '<p style="margin-top:20px"><a id="fiche" class="bt" href="/fiche">Ouvrir la fiche</a></p>',
    ),
  );
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  await fetch(`${MOCK}/__html-capture`, {
    method: 'POST',
    body: JSON.stringify({ mode: 'allowed', domains: [] }),
  });
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-parcours-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    colorScheme: 'light',
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  let n = 0;
  const image = async (p, nom) => {
    await pause(500);
    const cadre = p.url().includes('/popup.html')
      ? await p.evaluate(() => ({
          x: 0,
          y: 0,
          width: 360,
          height: Math.min(600, Math.ceil(document.body.getBoundingClientRect().height)),
        }))
      : undefined;
    await p.screenshot({
      path: `${OUT}/${String(++n).padStart(2, '0')}-${nom}.png`,
      ...(cadre ? { clip: cadre } : {}),
    });
    console.log(`image ${n} : ${nom}`);
  };
  const page = await ctx.newPage();
  await page.goto(`${SITE}/clients`);
  // Le popup, à sa taille réelle (360 px de large, 600 px de haut au plus), avec l'onglet du site comme onglet actif
  // Même fenêtre que le site (une autre taille fausserait la mesure des captures) : l'image est cadrée sur le popup
  const popup = await ctx.newPage();
  const ouvrir = async () => {
    await page.bringToFront();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    await pause(900);
  };
  const envoie = (m) => popup.evaluate((x) => chrome.runtime.sendMessage(x), m);
  const etapes = async () => (await envoie({ type: 'fd:status' }))?.steps ?? 0;
  const jusqua = async (k) => {
    for (let i = 0; i < 80 && (await etapes()) < k; i++) await pause(150);
  };

  // ───────────────────────── 1 et 2. Premier popup, connexion, accueil ─────────────────────────
  await ouvrir();
  await image(popup, 'popup-non-connecte');
  await popup.click('#login-other');
  await popup.fill('#email', 'camille@exemple.example');
  await popup.fill('#password', 'motdepasse-fictif');
  await image(popup, 'popup-connexion-par-e-mail');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  await ouvrir();
  await image(popup, 'popup-connecte-accueil');
  await popup.click('#modes [data-mode="clicks"]');
  await image(popup, 'popup-mode-captures-d-ecran');

  // ───────────────────────── 3. Capture d'écran : barre, clics, cartes, Terminer ─────────────────────────
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await envoie({ type: 'fd:start', workspaceId: WS, title: 'Créer un client', tabId });
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await pause(900);
  await image(page, 'capture-barre-au-depart');
  let k = 0;
  for (const id of ['#nouveau', '#filtrer', '#exporter']) {
    await page.locator(id).click({ delay: 120 });
    await jusqua(++k);
    await pause(700);
    await image(page, `capture-etape-${k}-carte`);
  }
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  // « Terminer » de la barre (dans son arbre caché)
  await page.evaluate(() =>
    [...document.querySelectorAll('[data-fd-ui]')]
      .map((h) => h.shadowRoot?.querySelector('.fin'))
      .find(Boolean)
      .click(),
  );

  // ───────────────────────── 4. Vérification ─────────────────────────
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForSelector('#state.is-done');
  await review.waitForSelector('#stage img');
  await pause(600);
  await image(review, 'verification-a-l-ouverture');
  const s = await review.evaluate(() => {
    const r = document.getElementById('stage').getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  await review.mouse.move(s.x + s.w * 0.08, s.y + s.h * 0.42);
  await review.mouse.down();
  await review.mouse.move(s.x + s.w * 0.2, s.y + s.h * 0.46, { steps: 4 });
  await review.mouse.move(s.x + s.w * 0.3, s.y + s.h * 0.5, { steps: 4 });
  await review.mouse.up();
  await image(review, 'verification-masque-ajoute-a-la-main');

  // ───────────────────────── 5 et 6. Envoi, puis « Démo envoyée » ─────────────────────────
  await ctx.route('**/storage/v1/object/**', async (route) => {
    await pause(1200);
    await route.continue();
  });
  const apres = ctx.waitForEvent('page', { timeout: 30000 }).catch(() => null);
  await review.click('#send');
  // Le bouton dit où en est l'envoi dès la première capture partie
  await review
    .waitForFunction(
      () =>
        /\d/.test(document.getElementById('send-text').textContent) &&
        !/captures?$/.test(document.getElementById('send-text').textContent.trim()),
      null,
      { timeout: 6000 },
    )
    .catch(() => undefined);
  await image(review, 'envoi-en-cours').catch(() => undefined);
  const editeur = await apres;
  await ctx.unrouteAll({ behavior: 'wait' });
  await pause(1500);
  console.log(`après l'envoi, onglet ouvert : ${editeur ? editeur.url() : 'aucun'}`);
  await ouvrir();
  await image(popup, 'popup-demo-envoyee');

  // ───────────────────────── 7. Page interactive : vérification et envoi ─────────────────────────
  await popup.click('#modes [data-mode="html"]');
  await image(popup, 'popup-mode-page-interactive');
  await popup.evaluate(() => chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true }));
  await page.goto(`${SITE}/clients`);
  await envoie({ type: 'fd:start', workspaceId: WS, title: 'Consulter une fiche', tabId, mode: 'html' });
  await page.bringToFront();
  await jusqua(1);
  await pause(1200);
  await image(page, 'page-interactive-barre-page-copiee');
  await page.click('#fiche', { delay: 100 });
  await jusqua(2);
  await pause(1200);
  const hreviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await envoie({ type: 'fd:stop' });
  const hreview = await hreviewP;
  await hreview.setViewportSize({ width: 1280, height: 800 });
  await hreview.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await pause(900);
  await image(hreview, 'page-interactive-verification');
  await ctx.route('**/functions/v1/html-ingest**', async (route) => {
    await pause(1200);
    await route.continue();
  });
  await hreview.click('#send');
  await pause(700);
  await image(hreview, 'page-interactive-envoi-en-cours').catch(() => undefined);
  // Après l'envoi, l'onglet passe à l'éditeur de l'app (que ce banc ne sert pas) : le popup dit « Démo envoyée »
  await pause(6000);
  await ctx.unrouteAll({ behavior: 'wait' });
  await ouvrir();
  await image(popup, 'page-interactive-popup-demo-envoyee');
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
