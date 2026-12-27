/**
 * Noms des étapes quand le site garde le même titre sur toutes ses routes (0.4.31 ; essais du 27/12 sur une vraie
 * application : « Explorer », « Explorer (2) »…). Site fictif à routes côté client, même titre de document et même
 * titre affiché partout, liens de navigation sans texte (icônes) :
 *  1. la première page garde le titre ;
 *  2. les suivantes prennent la fin de leur adresse, rendue lisible (« /explore/tags » donne « Tags ») ;
 *  3. une page sans titre de niveau 1 prend le premier titre de sa zone principale ;
 *  4. une adresse qui finit par un identifiant ne donne pas de nom : le numéro reste le dernier recours.
 * Le test sert lui-même son site. Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>ExempleSocial</title>
<style>body{font:16px system-ui;margin:0;padding:24px}nav a{display:inline-block;width:40px;height:40px;margin-right:8px;background:#dde;border-radius:8px}</style></head>
<body><nav><a id="tags" href="/explore/tags" data-route></a><a id="liens" href="/explore/liens-du-jour" data-route></a><a id="equipe" href="/equipe" data-route></a><a id="message" href="/explore/117857453819" data-route></a></nav>
<main id="vue"></main>
<script>
  const vue = document.getElementById('vue');
  function rendre() {
    const p = location.pathname;
    if (p === '/equipe') vue.innerHTML = '<h2>Notre équipe</h2><p>Camille et Léa, personnages fictifs.</p>';
    else vue.innerHTML = '<h1>Explorer</h1><p>Contenu de ' + p + '</p>';
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-route]');
    if (!a) return;
    e.preventDefault();
    history.pushState({}, '', a.getAttribute('href'));
    rendre();
  });
  addEventListener('popstate', rendre);
  rendre();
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
  await page.goto(`${SITE}/explore`);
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
  await popup.evaluate(() => chrome.storage.local.set({ 'fd.htmlKind': 'sandbox', 'fd.htmlNoticeOk': true }));
  const tabId = await popup.evaluate(
    async (u) => (await chrome.tabs.query({})).find((t) => t.url === u)?.id,
    page.url(),
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Routes',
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
  ok(await attendre(1), 'page de départ copiée');
  let n = 1;
  for (const id of ['#tags', '#liens', '#equipe', '#message']) {
    await page.waitForTimeout(900);
    await page.click(id, { delay: 100 });
    n += 1;
    ok(await attendre(n), `route suivante copiée (${id}) : étape ${n}`);
  }
  const debut = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.waitForTimeout(800);
  await review.click('#send');
  const fin = Date.now() + 40000;
  let steps = [];
  while (Date.now() < fin) {
    const log = (await (await fetch('http://localhost:54400/__log')).json()).slice(debut);
    steps = log
      .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps'))
      .map((l) => JSON.parse(l.body))
      .sort((a, b) => a.position - b.position);
    if (steps.length >= 5) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const noms = steps.map((s) => s.title);
  ok(
    JSON.stringify(noms) ===
      JSON.stringify(['Explorer', 'Tags', 'Liens du jour', 'Notre équipe', 'Explorer (2)']),
    `noms des étapes : le titre, puis la fin de l’adresse, le titre de la zone principale, et le numéro en dernier recours (${JSON.stringify(noms)})`,
  );
  ok(new Set(noms).size === noms.length && noms.length === 5, 'cinq étapes, jamais deux fois le même nom');
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
