/**
 * Démarrage sans barre (r109, constat 9) : une capture ne reste jamais « en cours » sans barre et sans rien dire.
 * Contre le faux Supabase. Trois cas, pour les captures d'écran, le HTML et la vidéo (faux flux) :
 *  1. Adresse connue d'avance comme impossible (onglet chrome://version) : la capture n'est pas tentée, le popup
 *     affiche « Cette page ne peut pas être capturée » / « Ouvrez la page à capturer. » (décision UX du 19/12).
 *  2. Refus inattendu de Chrome sur une page ordinaire (simulé, build des e2e) : « La capture n'a pas démarré.
 *     Rechargez la page à capturer, puis réessayez. », retour au choix du mode.
 *  3. Délai dépassé : la barre est posée mais ne répond pas en 5 s (simulé) : même issue, et la barre est retirée
 *     de la page.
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
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  const refused = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'chrome://version/*' }))[0]?.id,
  );
  ok(typeof refused === 'number', 'onglet de Chrome ouvert (la barre ne peut pas y être posée)');
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));

  const MODES = [
    { key: 'captures d’écran', start: { mode: 'clicks' } },
    { key: 'HTML', start: { mode: 'html' } },
    { key: 'vidéo', start: { mode: 'video', streamId: 'fd-e2e-faux-flux' } },
  ];
  const pageTab = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  const start = (tabId, extra) =>
    popup.evaluate(
      (a) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: a.WS,
          title: 'Sans barre',
          tabId: a.tabId,
          ...a.extra,
        }),
      { WS, tabId, extra },
    );
  /** Popup rouvert sur la page ordinaire : bandeau, modes, vue « capture en cours ». */
  const popupView = async () => {
    await page.bringToFront();
    await popup.reload();
    await popup.waitForSelector('#modes .mode');
    return {
      title: (await popup.locator('#error-title').innerText()).trim(),
      text: (await popup.locator('#error-text').innerText()).trim(),
      role: await popup.locator('#error').getAttribute('role'),
      shown: await popup.locator('#error').isVisible(),
      modes: await popup.locator('#modes .mode').count(),
      recording: await popup.locator('#recording').isVisible(),
    };
  };
  const barOnPage = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[data-fd-ui]')].some((h) => h.shadowRoot?.querySelector('.bar')),
    );

  for (const c of MODES) {
    // 1. Adresse interdite : rien n'est tenté
    await start(refused, c.start);
    await popup.waitForTimeout(500);
    let st = await status();
    let view = await popupView();
    ok(
      st.recording === false && st.steps === 0 && st.lastError === 'PAGE_NOT_CAPTURABLE',
      `${c.key} · adresse interdite (chrome://version) : capture non tentée (${JSON.stringify({ recording: st.recording, lastError: st.lastError })})`,
    );
    ok(
      view.shown &&
        view.title === 'Cette page ne peut pas être capturée' &&
        view.text.startsWith('Ouvrez la page à capturer.') &&
        view.role === 'alert' &&
        view.modes === 4 &&
        !view.recording,
      `${c.key} · adresse interdite : bandeau « Cette page ne peut pas être capturée », retour au choix du mode (${JSON.stringify(view)})`,
    );
    if (SHOTS && c.start.mode === 'clicks')
      await popup.screenshot({ path: `${SHOTS}/adresse-interdite.png` });

    // 2. Refus inattendu sur une page ordinaire
    await start(pageTab, { ...c.start, fakeBar: 'refused' });
    await popup.waitForTimeout(800);
    st = await status();
    view = await popupView();
    ok(
      st.recording === false && st.lastError === SAID && !(await barOnPage()),
      `${c.key} · barre refusée sur une page ordinaire : pas de capture « en cours » (${JSON.stringify({ recording: st.recording, lastError: st.lastError })})`,
    );
    ok(
      view.shown &&
        view.title === '' &&
        view.text === SAID &&
        view.role === 'alert' &&
        view.modes === 4 &&
        !view.recording,
      `${c.key} · barre refusée : « La capture n’a pas démarré… » (role=alert), retour au choix du mode (${JSON.stringify(view)})`,
    );
    if (SHOTS && c.start.mode === 'clicks')
      await popup.screenshot({ path: `${SHOTS}/demarrage-sans-barre.png` });

    // 3. Délai dépassé : barre posée, sans réponse en 5 s
    const t0 = Date.now();
    await start(pageTab, { ...c.start, fakeBar: 'silent' });
    const waited = Date.now() - t0;
    await popup.waitForTimeout(800);
    st = await status();
    view = await popupView();
    ok(
      waited >= 4500 &&
        waited < 12000 &&
        st.recording === false &&
        st.lastError === SAID &&
        !(await barOnPage()),
      `${c.key} · barre sans réponse : annulée après le délai de 5 s (${waited} ms), barre retirée de la page (${JSON.stringify({ recording: st.recording, lastError: st.lastError })})`,
    );
    ok(
      view.shown && view.text === SAID && view.modes === 4 && !view.recording,
      `${c.key} · barre sans réponse : même message, retour au choix du mode (${JSON.stringify(view)})`,
    );
  }

  // Attente du démarrage, popup resté ouvert (décision UX du 19/12) : rien avant 0,5 s, puis le bouton
  // occupé « Démarrage… » à la place de « Démarrer », réglages du mode figés ; à la fin, le message
  {
    await sw.evaluate(() => chrome.storage.session.remove('fd.recording'));
    await page.bringToFront();
    await popup.reload();
    await popup.waitForSelector('#modes .mode');
    await popup.evaluate(() => sessionStorage.setItem('fd.e2e.fakeBar', 'silent'));
    // Échec isolé (26/12) : le mode reste invisible. Si cela revient, le test dit ce que le popup affiche.
    await popup.click('#modes .mode[data-mode="clicks"]', { timeout: 8000 }).catch(async (e) => {
      const vu = await popup.evaluate(async () => ({
        visibles: [
          ...document.querySelectorAll('section, #error, .card, [role=dialog], [role=alert], [role=status]'),
        ]
          .filter((x) => x.getClientRects().length)
          .map(
            (x) =>
              `${x.id || x.className}: ${(x.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90)}`,
          ),
        etat: await chrome.runtime.sendMessage({ type: 'fd:status' }),
        session: Object.keys(await chrome.storage.session.get(null)),
      }));
      console.log(`NOT OK - le mode « Captures d’écran » n’est pas cliquable : ${JSON.stringify(vu)}`);
      throw e;
    });
    await popup.waitForSelector('#mv-start', { state: 'visible' });
    const seen = () =>
      popup.evaluate(() => {
        const vis = (id) => {
          const e = document.getElementById(id);
          return !!e && e.getClientRects().length > 0;
        };
        const busy = document.getElementById('perm-busy');
        return {
          start: vis('mv-start'),
          busy: vis('perm-busy'),
          text: busy.textContent.trim(),
          ariaBusy: busy.getAttribute('aria-busy'),
          setupBusy: document.getElementById('setup').getAttribute('aria-busy'),
          back: document.getElementById('mv-back').disabled,
          rows: document.getElementById('mv-rows').inert,
          // Recette UX : désactivés à l'œil (aria-disabled et opacité du style désactivé), pas seulement muets
          grey: [
            ...document.querySelectorAll(
              '#mv-back, #dest-change, #mv-rows [role="switch"], #mv-rows .seg button',
            ),
          ]
            .filter((e) => e.getClientRects().length)
            .map((e) => `${e.getAttribute('aria-disabled')}:${getComputedStyle(e).opacity}`),
          error: vis('error') ? document.getElementById('error-text').textContent.trim() : '',
        };
      });
    await popup.click('#mv-start');
    await popup.waitForTimeout(200);
    const early = await seen();
    ok(
      early.start && !early.busy && early.setupBusy === null && early.grey.every((g) => g === 'null:1'),
      `attente du démarrage : rien ne change avant 0,5 s (${JSON.stringify(early)})`,
    );
    await popup.waitForSelector('#perm-busy', { state: 'visible', timeout: 3000 }).catch(() => undefined);
    const waiting = await seen();
    ok(
      !waiting.start &&
        waiting.busy &&
        waiting.text === 'Démarrage…' &&
        waiting.ariaBusy === 'true' &&
        waiting.setupBusy === 'true' &&
        waiting.back &&
        waiting.rows &&
        waiting.grey.length >= 4 &&
        waiting.grey.every((g) => g === 'true:0.45'),
      `attente du démarrage : bouton occupé « Démarrage… », vue du mode figée (${JSON.stringify(waiting)})`,
    );
    if (SHOTS) await popup.screenshot({ path: `${SHOTS}/demarrage-attente.png` });
    await popup.waitForSelector('#perm-busy', { state: 'hidden', timeout: 10000 }).catch(() => undefined);
    await popup.waitForTimeout(300);
    const after = await seen();
    ok(
      !after.busy &&
        after.setupBusy === null &&
        !after.back &&
        !after.rows &&
        after.grey.every((g) => g === 'null:1') &&
        after.error === SAID,
      `attente du démarrage : à la fin, le message et la vue de nouveau utilisable (${JSON.stringify(after)})`,
    );
    await popup.evaluate(() => sessionStorage.removeItem('fd.e2e.fakeBar'));
    await sw.evaluate(() => chrome.storage.session.remove('fd.recording'));
  }

  // Popup ouvert sur un document PDF : la capture n'est pas proposée (modes désactivés, bandeau)
  const pdf = await ctx.newPage();
  await pdf.goto('http://localhost:54400/guide.pdf').catch(() => undefined);
  await pdf.bringToFront();
  await popup.reload();
  await popup.waitForSelector('#modes .mode');
  // Le bandeau « page impossible » arrive après la lecture de l'onglet actif : on attend son titre
  await popup
    .waitForFunction(() => document.querySelector('#error-title')?.textContent.trim(), null, {
      timeout: 8000,
    })
    .catch(() => undefined);
  const onPdf = {
    title: (await popup.locator('#error-title').innerText()).trim(),
    line: (await popup.locator('#page-line').innerText()).trim(),
    off: await popup
      .locator('#modes .mode')
      .evaluateAll((els) => els.every((e) => e.getAttribute('aria-disabled') === 'true')),
  };
  ok(
    onPdf.title === 'Cette page ne peut pas être capturée' && onPdf.off,
    `popup sur un PDF : « Cette page ne peut pas être capturée », les 4 modes désactivés (${JSON.stringify(onPdf)})`,
  );
  // Recette UX du lot 13 (P3) : page sans titre, le site n'est écrit qu'une fois
  ok(
    onPdf.line === 'Sur guide.pdf · localhost:54400',
    `popup sur un PDF sans titre : « Sur guide.pdf · localhost:54400 » (${onPdf.line})`,
  );
  await pdf.close();
  await sw.evaluate(() => chrome.storage.session.remove('fd.recording'));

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
