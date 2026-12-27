/**
 * « Page interactive » : fermer une fenêtre est une étape (0.4.29). Essai du 27/12 sur une vraie application : le
 * clic qui ouvre une fenêtre donnait bien une étape, mais celui qui la ferme n'en donnait pas ; le clic suivant
 * était alors rattaché à la copie « fenêtre ouverte », sur un élément caché sous son voile.
 *  1. Ouvrir la fenêtre : étape 2 (comme avant).
 *  2. La fermer par « Ok » : étape 3, la page sans la fenêtre.
 *  3. Le clic suivant (« Tarifs ») est le lien de l'étape 3, pas celui de la copie « fenêtre ouverte ».
 *  4. Un menu ouvert puis refermé ne fait toujours pas d'étape (« Même écran »).
 * Le test sert lui-même son site (port libre). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche produit</title>
<style>body{font:16px system-ui;margin:0;padding:24px}button{font:inherit;padding:8px 14px;margin-right:8px}
#voile{position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center}
#fenetre{background:#fff;padding:24px;border-radius:12px;width:360px}
#menu{position:absolute;background:#fff;border:1px solid #ccc;padding:8px;width:140px}</style></head>
<body><h1>Fiche produit</h1><p>ExempleCRM, logiciel fictif.</p>
<p><button id="ouvrir">Demander un devis</button><button id="tarifs">Tarifs</button><button id="plus">Plus</button></p>
<p id="etat"></p>
<script>
  document.getElementById('ouvrir').onclick = () => {
    const v = document.createElement('div');
    v.id = 'voile';
    v.innerHTML = '<div id="fenetre" role="dialog" aria-label="Devis"><h2>Votre devis</h2><p>Nous vous répondons sous 48 h.</p><button id="ok">Ok</button></div>';
    document.body.appendChild(v);
    document.getElementById('ok').onclick = () => v.remove();
  };
  document.getElementById('tarifs').onclick = () => (document.getElementById('etat').textContent = 'Tarifs : 19 € par mois');
  document.getElementById('plus').onclick = () => {
    const m = document.getElementById('menu');
    if (m) return m.remove();
    const n = document.createElement('div');
    n.id = 'menu';
    n.textContent = 'Exporter';
    document.getElementById('plus').after(n);
  };
</script></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(PAGE);
});

(async () => {
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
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
  await page.goto(`${SITE}/fiche`);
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
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
    page.url(),
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Fiche',
        tabId: a.tabId,
        mode: 'html',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  const etapes = async () =>
    (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' })))?.steps ?? 0;
  const attendre = async (n, ms = 15000) => {
    const fin = Date.now() + ms;
    while (Date.now() < fin) {
      if ((await etapes()) >= n) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  };
  const cliquer = async (sel) => {
    await page.waitForTimeout(900);
    await page.click(sel, { delay: 100 });
  };
  ok(await attendre(1), 'page de départ copiée');
  await cliquer('#ouvrir');
  ok(await attendre(2), 'ouvrir la fenêtre : étape 2');
  await cliquer('#ok');
  ok(await attendre(3), 'fermer la fenêtre par « Ok » : étape 3');
  // Un menu ouvert puis refermé : état passager, pas d'étape
  await cliquer('#plus');
  await page.waitForTimeout(2500);
  await cliquer('#plus');
  await page.waitForTimeout(2500);
  ok((await etapes()) === 3, `menu ouvert puis refermé : toujours 3 étapes (${await etapes()})`);
  await cliquer('#tarifs');
  await page.waitForTimeout(2500);
  const pages = await popup.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-html', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('pages').objectStore('pages').getAll();
          g.onsuccess = () =>
            res(
              g.result
                .sort((a, b) => a.order - b.order)
                .map((p) => ({ lien: p.clickLabel ?? null, fenetre: /id="fenetre"/.test(p.html) })),
            );
        };
      }),
  );
  ok(
    pages.length === 3 && !pages[0].fenetre && pages[1].fenetre && !pages[2].fenetre,
    `la fenêtre est dans la copie de l’étape 2 seulement (${JSON.stringify(pages.map((p) => p.fenetre))})`,
  );
  ok(
    pages[0]?.lien === 'Demander un devis' && pages[1]?.lien === 'Ok' && pages[2]?.lien === 'Tarifs',
    `chaque clic est le lien de la bonne étape : « Tarifs » sur la page sans fenêtre (${JSON.stringify(pages.map((p) => p.lien))})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
