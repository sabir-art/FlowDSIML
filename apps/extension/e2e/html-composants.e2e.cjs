/**
 * Lot 14 (vrais sites) : copie HTML d'une page faite de composants à « shadow DOM » (menus de
 * documentation, composants web). Ce qu'un composant n'affiche pas sur le site (menu replié, contenu sans
 * emplacement) ne doit pas apparaître sur la copie. Avant, la copie montrait le menu grand ouvert par-dessus
 * la page.
 *  1. Sur le site : le bouton du menu est visible, sa liste est repliée, le contenu sans emplacement est caché.
 *  2. Sur la copie relue sans script (comme le canevas de l'éditeur) : même chose, et le texte ordinaire reste.
 *  3. Ce que le composant dessine lui-même dans son arbre caché (la pastille « Carte ») est dans la copie,
 *     avec son style ; ce style ne déborde pas sur le reste de la page (décision du chef du 20/12 : arbre
 *     caché recopié à plat, nettoyage commun inchangé).
 * Le test sert lui-même sa page (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const SHOTS = process.env.SHOTS_DIR;
/** Site fictif : un menu en composant web (liste repliée dans l'arbre caché), un composant sans emplacement. */
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Documentation</title>
<style>body{font-family:sans-serif;margin:0;padding:24px}nav{display:flex;gap:16px;margin-bottom:24px}
.panneau{background:#eef;padding:16px;border:1px solid #99c;width:400px}</style></head><body>
<nav>
  <doc-menu><button slot="bouton" id="bouton">Outils</button>
    <div class="panneau" id="liste">Convertisseur de couleurs · Générateur d’ombres · Mélangeur</div></doc-menu>
  <doc-carte><p id="orphelin">Contenu que le composant ne place nulle part</p></doc-carte>
</nav>
<main><h1 id="titre">Guide de démarrage</h1><p id="texte">Ce guide explique les premières étapes.</p></main>
<script>
  customElements.define('doc-menu', class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'closed' }).innerHTML =
        '<slot name="bouton"></slot><div hidden><slot></slot></div>';
    }
  });
  customElements.define('doc-carte', class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' }).innerHTML =
        '<style>:host{display:block}.pastille{background:rgb(0, 128, 0);color:#fff;padding:4px}p{color:rgb(255, 0, 0)}</style>' +
        '<span class="pastille" id="pastille">Carte</span>';
    }
  });
</script></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE);
});
const vus = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      ['bouton', 'liste', 'orphelin', 'titre', 'texte'].map((id) => {
        const e = document.getElementById(id);
        return [id, !!e && (e.checkVisibility ? e.checkVisibility() : e.getClientRects().length > 0)];
      }),
    ),
  );
const ATTENDU = { bouton: true, liste: false, orphelin: false, titre: true, texte: true };
const pareil = (a) => JSON.stringify(a) === JSON.stringify(ATTENDU);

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
  await page.goto(`${SITE}/guide`);
  await page.locator('#titre').waitFor();
  const surSite = await vus(page);
  ok(
    pareil(surSite),
    `sur le site : bouton visible, liste repliée, contenu sans emplacement caché (${JSON.stringify(surSite)})`,
  );
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/composants-site.png` });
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
        title: 'Composants',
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
  ok((await status()).steps >= 1, 'la page est copiée');
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 20000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send', { timeout: 15000 });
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
  await ctx.close();
  // Relecture sans script, comme le canevas de l'éditeur
  const b = await chromium.launch();
  const lecteur = await b.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
  const copie = await lecteur.newPage();
  await copie.setContent(html);
  // Sans script, checkVisibility n'est pas lisible : la présence d'une boîte de mise en page fait foi
  const surCopie = Object.fromEntries(
    await Promise.all(
      Object.keys(ATTENDU).map(async (id) => [
        id,
        await copie
          .locator(`#${id}`)
          .isVisible()
          .catch(() => false),
      ]),
    ),
  );
  ok(pareil(surCopie), `sur la copie : même affichage que le site (${JSON.stringify(surCopie)})`);
  ok(
    /Convertisseur de couleurs/.test(html) && /id="liste"[^>]*display:\s*none/.test(html),
    'la liste repliée reste dans la copie, cachée (elle n’est pas supprimée)',
  );
  const dessine = await copie.evaluate(() => {
    const p = document.getElementById('pastille');
    return {
      pastille: !!p && p.getClientRects().length > 0,
      fond: p ? getComputedStyle(p).backgroundColor : '',
      texte: getComputedStyle(document.getElementById('texte')).color,
    };
  });
  ok(
    dessine.pastille && dessine.fond === 'rgb(0, 128, 0)',
    `ce que le composant dessine dans son arbre caché est copié, avec son style (${JSON.stringify(dessine)})`,
  );
  ok(
    dessine.texte !== 'rgb(255, 0, 0)',
    `le style du composant ne déborde pas sur le reste de la page (texte ${dessine.texte})`,
  );
  if (SHOTS) await copie.screenshot({ path: `${SHOTS}/composants-copie.png` });
  await b.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
