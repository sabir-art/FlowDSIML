/**
 * Lot 14 (vrais sites) : la vérification HTML n'annonce plus des centaines de « données personnelles » pour
 * un simple catalogue. Une application d'une page charge souvent un fichier de données dont les clés
 * s'appellent « name » : ces valeurs sont remplacées par précaution dans l'enregistrement (le masquage ne
 * change pas), mais elles gonflaient le chiffre du haut (423 sur une vraie liste de tâches).
 * Décision UX du 20/12 :
 *  1. Le chiffre du haut ne compte que ce qui est visible dans les pages copiées.
 *  2. Les valeurs remplacées dans les données chargées passent sur une ligne à part de la carte « Données
 *     personnelles remplacées » : « Et n valeurs dans les données chargées par la page, remplacées par
 *     précaution. »
 *  3. Ces valeurs restent bien remplacées dans ce qui est envoyé.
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
const SHOTS = process.env.SHOTS_DIR;
/** Site fictif : une liste de tâches qui charge un catalogue de 40 fiches (noms inventés, non affichés). */
const PRENOMS = ['Camille', 'Sacha', 'Louison', 'Maël', 'Noa', 'Charlie', 'Alix', 'Eden'];
const NOMS = ['Durand', 'Martin', 'Bernard', 'Petit', 'Moreau'];
const FICHES = PRENOMS.flatMap((p) => NOMS.map((n) => ({ name: `${p} ${n}`, role: 'auteur' })));
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Tâches</title></head>
<body style="font-family:sans-serif;padding:24px"><h1 id="titre">Tâches</h1>
<ul><li>Préparer la démo</li><li>Relire le guide</li></ul><p id="etat">Chargement…</p>
<script>
  fetch('/catalogue.json').then((r) => r.json()).then((d) => {
    window.__fiches = d;
    document.getElementById('etat').textContent = d.length + ' fiches chargées';
  });
</script></body></html>`;
const site = require('http').createServer((req, res) => {
  if (req.url.startsWith('/catalogue.json')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(FICHES));
  }
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE);
});
const journal = async () => (await fetch('http://localhost:54400/__log')).json();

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
  await page.goto(`${SITE}/taches`);
  await page.getByText('40 fiches chargées').waitFor();
  const debut = (await journal()).length;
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
        title: 'Tâches',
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
  await review.locator('section.grp').first().waitFor();
  const lu = await review.evaluate(() => {
    const carte = document.querySelector('section.grp[aria-labelledby="gt-pii"]');
    return {
      haut: document.querySelectorAll('#sumbar > div')[2]?.querySelector('.xs-n b')?.textContent ?? '?',
      carte: !!carte,
      visibles: carte?.querySelector('.cnt')?.textContent ?? '?',
      ligne: carte?.querySelector('#pii-data')?.textContent ?? '',
    };
  });
  if (SHOTS) await review.screenshot({ path: `${SHOTS}/donnees-chargees-verification.png`, fullPage: true });
  const n = Number((lu.ligne.match(/^Et (\d+) valeurs/) ?? [])[1] ?? 0);
  ok(
    lu.carte && lu.haut === lu.visibles && Number(lu.haut) < 5,
    `le chiffre du haut ne compte que le visible des pages copiées (haut ${lu.haut}, carte ${lu.visibles})`,
  );
  ok(
    n >= 30 &&
      lu.ligne === `Et ${n} valeurs dans les données chargées par la page, remplacées par précaution.`,
    `les valeurs des données chargées sont dites à part, dans la carte (« ${lu.ligne} »)`,
  );
  // Le masquage ne change pas : aucun des noms du catalogue ne part
  await review.click('#send');
  const limite = Date.now() + 30000;
  let envoi = [];
  while (Date.now() < limite) {
    envoi = (await journal()).slice(debut).filter((l) => l.u.startsWith('/functions/v1/html-ingest'));
    if (envoi.some((l) => l.live)) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  const parti = JSON.stringify(envoi);
  const fuites = FICHES.filter((f) => parti.includes(f.name)).map((f) => f.name);
  ok(
    envoi.some((l) => l.live) && fuites.length === 0,
    `masquage inchangé : aucun nom du catalogue dans ce qui est envoyé (${fuites.length} trouvé(s) sur ${FICHES.length})`,
  );
  await ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
