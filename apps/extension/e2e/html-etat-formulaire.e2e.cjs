/**
 * Lot 14 (vrais sites) : la copie HTML garde l'état AFFICHÉ des cases à cocher, des boutons radio et des
 * listes déroulantes, même quand c'est un script ou la personne qui les a changés (sans attribut dans la
 * page). Avant, ils ressortaient décochés et la liste revenait à son premier choix (panneau « Apparence »
 * d'une encyclopédie en ligne). Décision du 20/12 : `checked` et `selected` sont gardés par le nettoyage
 * commun ; le texte tapé dans un champ reste retiré (donnée personnelle ou mot de passe possibles).
 *  1. Sur le site : case cochée par script, radio « Large », liste sur « Sombre », champs remplis.
 *  2. Sur la copie relue sans script : même état coché et choisi ; aucun texte tapé nulle part.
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
/** Site fictif : réglages d'apparence posés par script, comme le fait un vrai site au chargement. */
const PAGE = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Apparence</title>
<style>body{font-family:sans-serif;padding:24px}label{display:block;margin:8px 0}</style></head><body>
<h1 id="titre">Apparence</h1>
<label><input type="checkbox" id="suivi"> Suivre les mises à jour</label>
<label><input type="checkbox" id="pub" checked> Recevoir les annonces</label>
<label><input type="radio" name="largeur" id="standard" checked> Standard</label>
<label><input type="radio" name="largeur" id="large"> Large</label>
<label>Couleur <select id="couleur"><option value="clair">Clair</option><option value="sombre">Sombre</option></select></label>
<label>Nom <input type="text" id="nom"></label>
<label>Mot de passe <input type="password" id="passe"></label>
<label>Note <textarea id="note"></textarea></label>
<script>
  document.getElementById('suivi').checked = true;
  document.getElementById('pub').checked = false;
  document.getElementById('large').checked = true;
  document.getElementById('couleur').value = 'sombre';
  document.getElementById('nom').value = 'Camille Durand';
  document.getElementById('passe').value = 'motdepasse-fictif';
  document.getElementById('note').value = 'note privée fictive';
</script></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(PAGE);
});
const etat = (page) =>
  page.evaluate(() => ({
    suivi: document.getElementById('suivi').checked,
    pub: document.getElementById('pub').checked,
    standard: document.getElementById('standard').checked,
    large: document.getElementById('large').checked,
    couleur: document.getElementById('couleur').value,
  }));
const ATTENDU = { suivi: true, pub: false, standard: false, large: true, couleur: 'sombre' };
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
  await page.goto(`${SITE}/apparence`);
  await page.locator('#titre').waitFor();
  const surSite = await etat(page);
  ok(
    pareil(surSite),
    `sur le site : case cochée par script, radio « Large », liste sur « Sombre » (${JSON.stringify(surSite)})`,
  );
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
        title: 'Apparence',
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
  // Relecture comme le canevas de l'éditeur. Les scripts de la page ne sont plus dans la copie : l'état lu
  // ici vient des seuls attributs gardés
  const b = await chromium.launch();
  const lecteur = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const copie = await lecteur.newPage();
  await copie.setContent(html);
  const surCopie = await etat(copie);
  ok(
    pareil(surCopie),
    `sur la copie : même état coché et choisi que sur le site (${JSON.stringify(surCopie)})`,
  );
  const champs = await copie.evaluate(() =>
    ['nom', 'passe', 'note'].map((id) => document.getElementById(id).value).join('|'),
  );
  ok(
    champs === '||' && !/Camille Durand|motdepasse-fictif|note privée fictive/.test(html),
    `aucun texte tapé dans la copie : ni dans les champs, ni ailleurs (« ${champs} »)`,
  );
  if (SHOTS) await copie.screenshot({ path: `${SHOTS}/etat-formulaire-copie.png` });
  await b.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
