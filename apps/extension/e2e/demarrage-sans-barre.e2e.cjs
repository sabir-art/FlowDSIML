/**
 * Démarrage sans barre (r109, constat 9) : si Chrome refuse de poser la barre dans la page (page interne, accès
 * non donné), la capture ne reste jamais « en cours » sans rien dire. Contre le faux Supabase.
 * Le refus est simulé par un onglet de Chrome lui-même (chrome://version), où aucune extension ne peut rien poser.
 * Pour chaque mode (captures d'écran, HTML, vidéo par faux flux) :
 *  - l'état revient au choix du mode (pas d'enregistrement en cours, aucune étape) ;
 *  - le popup affiche « La capture n'a pas démarré. Rechargez la page à capturer, puis réessayez. », role=alert ;
 *  - la liste des modes est de nouveau proposée, pas la vue « Capture en cours ».
 * Puis une capture normale démarre toujours sur une page ordinaire.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1). Aucune permission en plus.
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const SHOTS = process.env.SHOTS_DIR;
const WS = '11111111-1111-1111-1111-111111111111';
const SAID = 'La capture n’a pas démarré. Rechargez la page à capturer, puis réessayez.';

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 360, height: 600 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const closed = await ctx.newPage();
  await closed.goto('chrome://version/');
  const page = await ctx.newPage();
  await page.goto('http://localhost:54400/page');
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const refused = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'chrome://version/*' }))[0]?.id,
  );
  ok(typeof refused === 'number', 'onglet de Chrome ouvert (la barre ne peut pas y être posée)');
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));

  for (const c of [
    { key: 'captures d’écran', start: { mode: 'clicks' } },
    { key: 'HTML', start: { mode: 'html' } },
    { key: 'vidéo', start: { mode: 'video', streamId: 'fd-e2e-faux-flux' } },
  ]) {
    await popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Sans barre',
          tabId: a.tabId,
          ...a.start,
        }),
      { WS, tabId: refused, start: c.start },
    );
    await popup.waitForTimeout(800);
    const st = await status();
    ok(
      st.recording === false && st.steps === 0 && st.lastError === SAID,
      `${c.key} · barre refusée : pas de capture « en cours », message gardé (${JSON.stringify({ recording: st.recording, steps: st.steps, lastError: st.lastError })})`,
    );
    await page.bringToFront();
    await popup.reload();
    await popup.waitForSelector('#modes .mode');
    const view = {
      text: (await popup.locator('#error-text').innerText()).trim(),
      role: await popup.locator('#error').getAttribute('role'),
      shown: await popup.locator('#error').isVisible(),
      modes: await popup.locator('#modes .mode').count(),
      recording: await popup.locator('#recording').isVisible(),
    };
    ok(
      view.shown && view.text === SAID && view.role === 'alert' && view.modes === 4 && !view.recording,
      `${c.key} · popup : « La capture n’a pas démarré… » (role=alert), retour au choix du mode (${JSON.stringify(view)})`,
    );
    if (SHOTS && c.start.mode === 'clicks')
      await popup.screenshot({ path: `${SHOTS}/demarrage-sans-barre.png` });
  }

  // Une capture normale démarre toujours, et efface le message
  const tabId = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Avec barre',
        tabId: a.tabId,
      }),
    { WS, tabId },
  );
  await page.bringToFront();
  const bar = await page.waitForSelector('[data-fd-ui]', { timeout: 10000 }).then(
    () => true,
    () => false,
  );
  const st = await status();
  ok(
    bar && st.recording === true && st.lastError === null,
    `page ordinaire : la capture démarre, la barre s’affiche, plus de message (${JSON.stringify({ bar, recording: st.recording, lastError: st.lastError })})`,
  );
  await ctx.close();
})();
