/**
 * Terminer sans donnée repérée. Depuis la 0.4.25 (spec extension-0425-nouvel-utilisateur, P2-1), rien ne part
 * seul : la vérification s'ouvre au premier plan et attend « Envoyer », puis l'éditeur s'ouvre (nouvelle démo dans
 * le dossier choisi, ou ajout à une démo). Contre le faux Supabase (mock-supabase.cjs), page /propre sans donnée
 * personnelle.
 * Usage : comme capture.e2e.cjs (WXT_APP_URL=http://localhost:54400 obligatoire), puis
 * node e2e/terminer.e2e.cjs. SHOTS_DIR pour les captures.
 */
const { chromium } = require('playwright');
// L'éditeur s'ouvre après l'envoi sur le faux serveur : construction vérifiée avant tout
require('./build-app-url.cjs')();
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const SHOTS = process.env.SHOTS_DIR;
const WS = '11111111-1111-1111-1111-111111111111';

(async () => {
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
  const until = async (f, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await f()) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return false;
  };

  const from = (await (await fetch('http://localhost:54400/__log')).json()).length;
  // Onglet de l'app déjà ouvert : c'est lui qui recevra l'éditeur
  const app = await ctx.newPage();
  await app.goto('http://localhost:54400/#/demos');
  const page = await ctx.newPage();
  await page.goto('http://localhost:54400/propre');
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
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const tabId = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/propre*' }))[0].id,
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Projets',
        // L64 §2 : nouvelle démo dans le dossier « Ventes »
        folderId: 'f-ventes',
        tabId: a.tabId,
        mode: 'clicks',
      }),
    { tabId, WS },
  );
  await page.bringToFront();
  await page.locator('[data-fd-ui]').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(600);
  await page.click('#nouveau');
  ok(await until(async () => (await status()).steps === 1), 'première étape capturée');
  await page.waitForTimeout(500);
  await page.click('#filtrer');
  ok(await until(async () => (await status()).steps === 2), 'deuxième étape capturée');
  await page.waitForTimeout(500);

  // 0.4.25 (spec extension-0425-nouvel-utilisateur, P2-1) : Terminer sans donnée repérée n'envoie plus rien
  // seul. La vérification s'ouvre au premier plan et attend « Envoyer » ; ensuite l'éditeur s'ouvre.
  const log = async () => (await (await fetch('http://localhost:54400/__log')).json()).slice(from);
  const ecrits = async () =>
    (await log()).filter((l) => l.m === 'POST' && /^\/rest\/v1\/(demos|steps)/.test(l.u)).length;
  const editeur = (re) => until(async () => ctx.pages().some((p) => re.test(p.url())), 20000);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'), { timeout: 15000 });
  await page.evaluate(() => document.querySelector('[data-fd-ui]').shadowRoot.querySelector('.fin').click());
  const review = await reviewP;
  await review.waitForSelector('#state.is-done');
  await review.waitForTimeout(3000);
  if (SHOTS) await review.screenshot({ path: `${SHOTS}/terminer-verification.png` }).catch(() => undefined);
  const attente = await review.evaluate(() => ({
    visible: document.visibilityState,
    bouton: document.querySelector('#send').textContent.trim(),
    actif: !document.querySelector('#send').disabled,
  }));
  ok(
    attente.visible === 'visible' &&
      attente.bouton === 'Envoyer 2 captures' &&
      attente.actif &&
      (await ecrits()) === 0 &&
      !/22222222-2222-2222-2222-222222222222/.test(app.url()),
    `Terminer sans donnée repérée : la vérification s’ouvre au premier plan et rien ne part sans clic (${JSON.stringify(attente)}, ${await ecrits()} écriture)`,
  );
  ok(
    await until(() => page.evaluate(() => !document.querySelector('[data-fd-ui]')), 5000),
    'la barre se retire de la page capturée à la fin de la capture',
  );
  await review.click('#send');
  ok(
    await editeur(/#\/demos\/22222222-2222-2222-2222-222222222222\/edit/),
    `« Envoyer » : l’éditeur de la nouvelle démo s’ouvre (${ctx
      .pages()
      .map((p) => p.url().replace('http://localhost:54400', ''))
      .filter((u) => u.startsWith('/#'))
      .join(' , ')})`,
  );
  const st = await status();
  ok(!st.recording && st.steps === 0, 'capture terminée');
  const created = (await log()).filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/demos'));
  ok(
    created.length === 1 && JSON.parse(created[0].body).folder_id === 'f-ventes',
    `L64 §2 : la nouvelle démo est créée dans le dossier choisi (${created[0]?.body?.slice(0, 120)})`,
  );

  // L64 §2 : Ajouter à une démo existante : pas de nouvelle démo, étapes à la fin, éditeur sans « ready »
  const from2 = (await log()).length + from;
  await page.bringToFront();
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Projets',
        tabId: a.tabId,
        mode: 'clicks',
        appendDemo: { id: '55555555-5555-4555-8555-555555555555', title: 'Créer une facture' },
      }),
    { tabId, WS },
  );
  await page.locator('[data-fd-ui]').first().waitFor({ state: 'attached' });
  await page.waitForTimeout(600);
  await page.click('#nouveau');
  ok(await until(async () => (await status()).steps === 1), 'ajout : étape capturée');
  await page.waitForTimeout(500);
  await app.goto('http://localhost:54400/#/demos');
  await page.bringToFront();
  const review2P = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'), { timeout: 15000 });
  await page.evaluate(() => document.querySelector('[data-fd-ui]').shadowRoot.querySelector('.fin').click());
  const review2 = await review2P;
  await review2.waitForSelector('#state.is-done');
  await review2.click('#send');
  ok(
    await editeur(/#\/demos\/55555555-5555-4555-8555-555555555555\/edit$/),
    'ajout : après « Envoyer », l’éditeur de la démo choisie s’ouvre, sans « Démo prête »',
  );
  const log2 = (await (await fetch('http://localhost:54400/__log')).json()).slice(from2);
  const steps2 = log2
    .filter((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps'))
    .map((l) => JSON.parse(l.body));
  ok(
    !log2.some((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/demos')) &&
      steps2.length === 1 &&
      steps2[0].demo_id === '55555555-5555-4555-8555-555555555555',
    `ajout : aucune démo créée, l’étape va dans la démo choisie (${steps2.length})`,
  );
  await ctx.close();
})();
