/**
 * Lot 15 (vrais sites) : application d'une page dont un bouton attend le serveur avant de changer d'écran
 * (« Se connecter » d'un site d'administration). L'écran bouge d'abord (message d'attente), puis l'adresse
 * change quand la réponse arrive. Avant : l'état d'attente était copié comme une étape, et la page
 * d'arrivée n'était jamais copiée (la démo montrait deux fois la connexion, jamais le tableau de bord).
 *  1. La page d'arrivée est copiée, à sa nouvelle adresse.
 *  2. L'état d'attente n'est pas une étape : deux pages en tout, la connexion puis le tableau de bord.
 *  3. Le clic reste le lien de la première page vers la seconde.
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
/** Site fictif : la connexion affiche un écran d'attente, puis le tableau de bord 1,4 s plus tard. */
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Administration</title>
<style>body{font-family:sans-serif;margin:0;padding:24px}section{min-height:420px;padding:24px;border:1px solid #ccd}</style></head>
<body><div id="app"><section><h1 id="titre">Connexion</h1><p>Identifiant de démonstration : demo</p>
<button id="entrer" style="font-size:18px;padding:10px">Se connecter</button></section></div>
<script>
  document.getElementById('entrer').addEventListener('click', () => {
    const app = document.getElementById('app');
    app.innerHTML = '<section><h1>Connexion en cours</h1><p>Vérification de vos identifiants…</p></section>';
    setTimeout(() => {
      location.hash = '#/tableau';
      app.innerHTML = '<section><h1 id="arrivee">Tableau de bord</h1><p>Ventes du mois : 42</p><button id="suite">Voir les commandes</button></section>';
    }, 1400);
  });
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
  await page.goto(`${SITE}/admin`);
  await page.locator('#entrer').waitFor();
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
        title: 'Administration',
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
  ok((await status()).steps >= 1, 'la page de connexion est copiée');
  await page.waitForTimeout(800);
  await page.locator('#entrer').click({ delay: 120 });
  await page.locator('#arrivee').waitFor({ timeout: 8000 });
  // La copie de la page d'arrivée se fait après l'affichage stable : on attend que le compteur ne bouge plus
  let stable = 0;
  let vu = -1;
  const limite = Date.now() + 20000;
  while (Date.now() < limite && stable < 12) {
    const n = (await status()).steps;
    const occupe = await page.evaluate(() =>
      [...document.querySelectorAll('[data-fd-ui]')].some((h) => h.hasAttribute('data-fd-watching')),
    );
    stable = n === vu && !occupe ? stable + 1 : 0;
    vu = n;
    await new Promise((r) => setTimeout(r, 250));
  }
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
          g.onsuccess = () =>
            res(
              g.result
                .sort((a, b) => a.order - b.order)
                .map((p) => ({
                  url: p.url.replace(/^https?:\/\/[^/]+/, ''),
                  titre: (p.html.match(/<h1[^>]*>([^<]*)</) ?? [])[1] ?? '',
                  lien: p.clickLabel ?? null,
                })),
            );
        };
      }),
  );
  await ctx.close();
  const vue = JSON.stringify(pages);
  ok(
    pages.some((p) => p.url.endsWith('#/tableau') && p.titre === 'Tableau de bord'),
    `la page d’arrivée est copiée, à sa nouvelle adresse (${vue})`,
  );
  ok(
    pages.length === 2 && !pages.some((p) => p.titre === 'Connexion en cours'),
    `l’état d’attente n’est pas une étape : deux pages, la connexion puis le tableau de bord (${pages.map((p) => p.titre).join(' → ')})`,
  );
  ok(
    pages[0]?.titre === 'Connexion' && pages[0]?.lien === 'Se connecter',
    `le clic « Se connecter » reste le lien de la première page (${pages[0]?.lien})`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
