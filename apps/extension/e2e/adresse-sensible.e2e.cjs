/**
 * Lot 15 (vrais sites) : formulaire envoyé par l'adresse (méthode GET). Le site écrit alors dans l'adresse
 * de la page d'arrivée tout ce qu'on a tapé, mot de passe compris. Avant : cette adresse partait telle
 * quelle avec l'étape (page_url, fiche de la page, enregistrement vivant).
 *  1. Rien de ce que l'extension envoie ne contient le mot de passe tapé, ni l'adresse e-mail tapée.
 *  2. L'adresse garde le reste : le chemin et les paramètres sans risque.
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
/** Site fictif : un formulaire d'inscription envoyé par l'adresse, puis une page de confirmation. */
const SAISI = 'motdepasse-fictif-54429';
const MAIL = 'camille@exemple.example';
const page1 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Inscription</title></head>
<body style="font-family:sans-serif;padding:24px"><h1>Inscription</h1>
<form method="get" action="/merci">
<p><label>Adresse e-mail <input name="contact" id="contact"></label></p>
<p><label>Mot de passe <input type="password" name="motdepasse" id="mdp"></label></p>
<input type="hidden" name="offre" value="essai">
<button id="envoyer" style="font-size:18px;padding:10px">Créer mon compte</button></form></body></html>`;
const page2 = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Merci</title></head>
<body style="font-family:sans-serif;padding:24px"><h1 id="merci">Compte créé</h1>
<p>Votre essai commence aujourd’hui.</p><button id="suite">Continuer</button></body></html>`;
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(req.url.startsWith('/merci') ? page2 : page1);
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
  await page.goto(`${SITE}/inscription`);
  await page.locator('#envoyer').waitFor();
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
        title: 'Inscription',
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
  ok((await status()).steps >= 1, 'la page du formulaire est copiée');
  await page.waitForTimeout(800);
  await page.locator('#contact').click({ delay: 120 });
  await page.keyboard.type(MAIL);
  await page.locator('#mdp').click({ delay: 120 });
  await page.keyboard.type(SAISI);
  await page.locator('#envoyer').click({ delay: 120 });
  await page.locator('#merci').waitFor({ timeout: 8000 });
  ok(page.url().includes(SAISI), 'le site écrit bien le mot de passe dans l’adresse de la page d’arrivée');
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
  const debut = (await (await fetch('http://localhost:54400/__log')).json()).length;
  await review.click('#send');
  const journal = async () => (await (await fetch('http://localhost:54400/__log')).json()).slice(debut);
  const etapes = (log) => log.filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps') && l.body);
  const limiteEnvoi = Date.now() + 60000;
  while (Date.now() < limiteEnvoi && etapes(await journal()).length < 2)
    await new Promise((r) => setTimeout(r, 300));
  await new Promise((r) => setTimeout(r, 1500));
  const log = await journal();
  await ctx.close();
  const tout = JSON.stringify(log);
  const adresses = etapes(log).map((l) => JSON.parse(l.body).page_url ?? '');
  ok(etapes(log).length >= 2, `les deux pages sont envoyées (${etapes(log).length} étapes)`);
  ok(!tout.includes(SAISI), 'rien de ce qui est envoyé ne contient le mot de passe tapé');
  ok(!tout.includes(MAIL) && !tout.includes(encodeURIComponent(MAIL)), 'ni l’adresse e-mail tapée');
  ok(
    adresses.some((u) => u.includes('/merci?') && u.includes('motdepasse=***') && u.includes('offre=essai')),
    `l’adresse garde le chemin et les paramètres sans risque (${adresses.map((u) => u.replace(/^https?:\/\/[^/]+/, '')).join(' , ')})`,
  );
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
