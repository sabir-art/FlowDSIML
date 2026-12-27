/**
 * « Bulle à placer », page interactive guidée (0.4.30, spec docs/ux/specs/bulle-a-placer-0430.md §1 et §2).
 * La bulle d'un clic est posée sur la dernière page copiée. Si ce qui est cliqué y était caché, l'étape et le texte
 * de la bulle sont gardés, sans sélecteur ni position, avec le marqueur `options.anchor = "missing"`.
 *  1. témoin : le clic qui ouvre une fenêtre, bulle posée comme toujours ;
 *  2. couverte : la fenêtre est fermée au clavier (Échap : pas de clic, donc pas de nouvelle copie), puis un clic
 *     est fait sur un bouton que son voile couvrait dans la page copiée (la page sans la fenêtre devient ensuite
 *     l'étape 3).(la page sans la fenêtre devient ensuite
 *     l'étape 3).
 * Vérification : ligne d'information et état « Bulle à placer » de la page ; l'envoi n'est pas bloqué.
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
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche produit</title>
<style>body{font:16px system-ui;margin:0;padding:24px}button{font:inherit;padding:8px 14px;margin-right:8px}
#voile{position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center}
#fenetre{background:#fff;padding:24px;border-radius:12px;width:360px}</style></head>
<body><h1>Fiche produit</h1><p>ExempleCRM, logiciel fictif.</p>
<p><button id="ouvrir">Demander un devis</button><button id="tarifs">Tarifs</button></p><p id="etat"></p>
<script>
  document.getElementById('ouvrir').onclick = () => {
    const v = document.createElement('div');
    v.id = 'voile';
    v.innerHTML = '<div id="fenetre" role="dialog" aria-label="Devis"><h2>Votre devis</h2><p>Nous vous répondons sous 48 h.</p></div>';
    document.body.appendChild(v);
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.getElementById('voile')?.remove(); });
  document.getElementById('tarifs').onclick = () => (document.getElementById('etat').textContent = 'Tarifs : 19 € par mois');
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
  await popup.evaluate(() => chrome.storage.local.set({ 'fd.htmlKind': 'guided', 'fd.htmlNoticeOk': true }));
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
  ok(await attendre(1), 'page de départ copiée');
  await page.waitForTimeout(900);
  await page.click('#ouvrir', { delay: 100 });
  ok(await attendre(2), 'ouvrir la fenêtre : étape 2 (la copie montre la fenêtre et son voile)');
  await page.waitForTimeout(900);
  // Fermée au clavier : aucun clic, donc aucune nouvelle copie
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  await page.click('#tarifs', { delay: 100 });
  await page.waitForTimeout(2500);
  // Le clic est rattaché à la copie « fenêtre ouverte » (étape 2) ; la page sans la fenêtre est ensuite copiée
  // (0.4.29 : ce qui avait fait le dernier écran a disparu), c'est l'étape 3
  ok(
    await attendre(3),
    `le clic qui suit la fermeture au clavier : étape 3, la page sans la fenêtre (${await etapes()})`,
  );

  const debut = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/html-review.html'), { timeout: 30000 });
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.waitForTimeout(800);
  const vu = await review.evaluate(() => ({
    note: (document.querySelector('#anchor-note')?.hidden
      ? ''
      : (document.querySelector('#anchor-note')?.textContent ?? '')
    )
      .replace(/\s+/g, ' ')
      .trim(),
    icone: !!document.querySelector('#anchor-note svg'),
    envoi: !document.querySelector('#send').disabled,
  }));
  ok(
    vu.note ===
      '1 étape sans bulle placée : ce que vous avez cliqué était caché à l’écran. Vous placerez la bulle dans l’éditeur.' &&
      vu.icone,
    `vérification : ligne d’information, avec son icône (${vu.note})`,
  );
  // La liste des pages est repliée : dépliée, la page concernée dit « Bulle à placer »
  await review.locator('[data-key="toggle:pages"]').click();
  await review.waitForTimeout(400);
  const liste = (await review.locator('#groups').innerText()).replace(/\s+/g, ' ');
  ok(
    /Bulle à placer/.test(liste),
    `vérification : la page concernée dit « Bulle à placer » (${liste.slice(0, 160)})`,
  );
  ok(vu.envoi, 'vérification : l’envoi n’est pas bloqué');
  await review.click('#send');
  const lire = async () => (await (await fetch('http://localhost:54400/__log')).json()).slice(debut);
  const fin = Date.now() + 40000;
  let log = [];
  while (Date.now() < fin) {
    log = await lire();
    if (log.filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps')).length >= 3) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const steps = log
    .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps'))
    .map((l) => JSON.parse(l.body))
    .sort((a, b) => a.position - b.position);
  const bulles = log
    .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/hotspots'))
    .map((l) => JSON.parse(l.body));
  const de = (s) => bulles.find((h) => h.step_id === s?.id);
  ok(
    steps.length === 3 &&
      steps[0].options?.anchor === undefined &&
      steps[2].options?.anchor === undefined &&
      steps[1].options?.anchor === 'missing' &&
      steps[1].options?.anchorWhy === 'covered' &&
      !!steps[1].options?.address,
    `envoi : marqueur « covered » sur l’étape 2 seulement, les autres options gardées (${JSON.stringify(steps.map((s) => s.options))})`,
  );
  ok(
    !!de(steps[0])?.sel &&
      !!de(steps[1]) &&
      de(steps[1]).sel === undefined &&
      de(steps[1]).x === 0.5 &&
      de(steps[1]).y === 0.5 &&
      /Tarifs/.test(de(steps[1]).title ?? ''),
    `envoi : la bulle de l’étape 2 garde son texte, sans sélecteur ni position ; celle du témoin garde les siens (${JSON.stringify(bulles.map((h) => [h.title, h.sel ?? null, h.x, h.y]))})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
