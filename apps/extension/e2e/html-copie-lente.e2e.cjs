/**
 * Lot 15 (vrais sites, D14) : la personne change d'écran pendant qu'une copie HTML se termine. Ranger les
 * images dans la copie peut durer plusieurs secondes sur un site riche (tableau de bord d'administration).
 * Avant : la copie gardait le contenu de l'écran d'avant avec le titre et l'adresse du suivant, et la page
 * suivante n'était jamais copiée.
 *  1. La copie en cours garde le titre et l'adresse de SON écran.
 *  2. La page où l'on arrive pendant la copie est copiée ensuite, une seule fois.
 * Le test sert lui-même son site (port libre choisi au lancement) : l'image de la page « Stock » met 2,5 s à être relue pour la copie.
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
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
/** Site fictif : application d'une page (Accueil, Stock, Clients). L'image du stock est lente à relire. */
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Accueil</title>
<style>body{font-family:sans-serif;margin:0;padding:24px}main{min-height:420px;padding:24px;border:1px solid #ccd}
nav button{font-size:16px;padding:8px}</style></head>
<body><nav><button data-p="stock">Stock</button> <button data-p="clients">Clients</button></nav>
<main id="vue"><h1>Accueil</h1><p>Bienvenue dans la boutique de démonstration.</p></main>
<script>
  const vues = {
    stock: '<h1>Stock</h1><p>Affiches en réserve : 128</p><img src="/affiche.svg" width="120" height="80" alt="Affiche">',
    clients: '<h1>Clients</h1><p>Clients du mois : 42</p>',
  };
  for (const b of document.querySelectorAll('nav button'))
    b.addEventListener('click', () => {
      history.pushState({}, '', '/' + b.dataset.p);
      document.title = b.textContent;
      document.getElementById('vue').innerHTML = vues[b.dataset.p];
    });
</script></body></html>`;
const IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#a3195b"/></svg>';
const site = require('http').createServer((req, res) => {
  if (req.url.startsWith('/affiche.svg')) {
    // La page affiche l'image tout de suite ; sa relecture pour la copie (une demande de script, pas d'une
    // balise image) est lente
    const attente = req.headers['sec-fetch-dest'] === 'image' ? 0 : 2500;
    setTimeout(() => {
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'no-store' });
      res.end(IMAGE);
    }, attente);
    return;
  }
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
  await page.goto(`${SITE}/`);
  await page.locator('nav button').first().waitFor();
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
        title: 'Boutique',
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
  ok((await status()).steps >= 1, 'la page d’accueil est copiée');
  await page.waitForTimeout(3500);
  const occupee = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-fd-ui]')].some((h) =>
        h.shadowRoot?.querySelector('.bar.is-busy, .cap[aria-disabled=true]'),
      ),
    );
  await page.locator('[data-p=stock]').click({ delay: 120 });
  // La copie de « Stock » a commencé (image lente) : on change d'écran avant qu'elle finisse
  const debut = Date.now() + 6000;
  while (Date.now() < debut && !(await occupee())) await new Promise((r) => setTimeout(r, 50));
  const enCours = await occupee();
  await page.waitForTimeout(400);
  await page.locator('[data-p=clients]').click({ delay: 120 });
  ok(enCours && (await occupee()), 'on change d’écran pendant que la copie de « Stock » se termine');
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
                  nom: p.heading ?? p.title,
                })),
            );
        };
      }),
  );
  await ctx.close();
  const vue = JSON.stringify(pages);
  const stock = pages.filter((p) => p.titre === 'Stock');
  const clients = pages.filter((p) => p.titre === 'Clients');
  ok(
    stock.length === 1 && stock[0].url === '/stock' && stock[0].nom === 'Stock',
    `la copie de « Stock » garde son titre et son adresse (${vue})`,
  );
  ok(
    clients.length === 1 && clients[0].url === '/clients' && clients[0].nom === 'Clients',
    `la page « Clients », arrivée pendant la copie, est copiée ensuite, une seule fois (${pages.map((p) => p.titre).join(' → ')})`,
  );
  ok(pages.length === 3, `trois pages en tout : Accueil, Stock, Clients (${pages.length})`);
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
