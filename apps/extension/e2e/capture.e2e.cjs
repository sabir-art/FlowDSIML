/**
 * Test de bout en bout de l'extension contre un faux Supabase (mock-supabase.cjs).
 * Usage :
 *   node e2e/mock-supabase.cjs &
 *   WXT_E2E=1 WXT_DEBUGGER=1 WXT_SUPABASE_URL=http://localhost:54400 WXT_SUPABASE_ANON_KEY=anon \
 *     WXT_APP_URL=http://localhost:54400 pnpm build
 * WXT_APP_URL est nécessaire : après l'envoi, l'éditeur s'ouvre sur le faux serveur (sinon sur l'adresse
 * par défaut de l'app, et « après envoi : ouverture de l'éditeur » échoue). Vaut pour video, guided, html.
 *   node e2e/capture.e2e.cjs
 * Nécessite Playwright et Chromium (préinstallés dans l'environnement de dev).
 */
const { chromium } = require('playwright');
// L'éditeur s'ouvre après l'envoi sur le faux serveur : construction vérifiée avant tout
require('./build-app-url.cjs')();
(async () => {
  const path = require('path');
  const os = require('os');
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(
    require('fs').mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')),
    {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    },
  );
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  // Le journal du faux serveur s'accumule d'un test à l'autre (CI) : seules les requêtes de ce test comptent
  const logStart = (await (await fetch('http://localhost:54400/__log')).json()).length;
  const getLog = async () => (await (await fetch('http://localhost:54400/__log')).json()).slice(logStart);
  const page = await ctx.newPage();
  await page.goto('http://localhost:54400/page');
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.waitForSelector('#modes .mode');
  // Le nom de l'espace s'écrit après la liste des modes : on attend le texte avant de le lire (test instable sinon)
  await popup
    .waitForFunction(() => document.querySelector('#workspace-one')?.textContent.trim(), null, {
      timeout: 10000,
    })
    .catch(() => {});
  const wsOpts = [(await popup.locator('#workspace-one').textContent()).trim()];
  // Démarrage via message (le popup ouvert dans un onglet n'a pas l'onglet test comme onglet actif)
  const tabId = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  const st = await popup.evaluate(
    async (tabId) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: '11111111-1111-1111-1111-111111111111',
        title: 'Test',
        tabId,
      }),
    tabId,
  );
  await page.bringToFront();
  await page.waitForTimeout(800);
  const badge = await page.$('[data-fd-ui]');
  await page.click('#go');
  await page.waitForTimeout(2500);
  const status = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const logDuring = await getLog();
  // Pause : un clic pendant la pause ne crée pas d'étape
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:pause' }));
  await page.bringToFront();
  await page.click('#go');
  await page.waitForTimeout(1500);
  const paused = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await popup.bringToFront();
  await popup.reload();
  await popup.waitForSelector('#recording:not([hidden])');
  if (process.env.SHOTS_DIR) await popup.screenshot({ path: `${process.env.SHOTS_DIR}/popup-recording.png` });
  const pauseLabel = await popup.textContent('#pause');

  // Fin : l'écran de vérification s'ouvre, rien n'est encore envoyé
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  review.on('console', (m) => process.env.DEBUG && console.log('# console', m.type(), m.text()));
  review.on('pageerror', (e) => console.log('# pageerror', e.message));
  await review.waitForSelector('#state.is-done');
  await review.waitForSelector('.rv-row');
  const types = await review.$$eval('.rv-row', (els) => els.map((e) => e.dataset.type));
  const excerpts = await review.$$eval('.rv-row__excerpt', (els) => els.map((e) => e.textContent).join(' '));
  if (process.env.SHOTS_DIR)
    await review.screenshot({ path: `${process.env.SHOTS_DIR}/f1-verification-flous.png` });
  // Faux positif : décocher le nom en colonne (un par un)
  const first = review.locator('.rv-row[data-type="address"] .rv-switch').first();
  await first.click();
  const unticked = await first.getAttribute('aria-checked');
  const warn = await review.textContent('#warning');
  if (process.env.SHOTS_DIR)
    await review.screenshot({ path: `${process.env.SHOTS_DIR}/f1-verification-decoche.png` });
  const logBeforeSend = await getLog();
  await review.click('#send');
  await review.waitForURL(/22222222-2222-2222-2222-222222222222/, { timeout: 15000 }).catch(() => {});
  const finalUrl = review.url();
  if (!finalUrl.includes('22222222'))
    console.log('# erreur d’envoi :', finalUrl, await review.textContent('#error').catch(() => '?'));

  // Seconde capture puis annulation : rien n'est envoyé, le tampon local est vidé
  await popup.evaluate(
    async (tabId) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: '11111111-1111-1111-1111-111111111111',
        title: 'B',
        tabId,
      }),
    tabId,
  );
  await page.bringToFront();
  await page.waitForTimeout(800);
  await page.click('#go');
  await page.waitForTimeout(2000);
  const nUploadsBefore = (await getLog()).filter((l) =>
    l.u.startsWith('/storage/v1/object/captures/'),
  ).length;
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
  const cancelled = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const log = await getLog();
  await ctx.close();
  const ok = (cond, label) => {
    console.log(`${cond ? 'ok' : 'NOT OK'} - ${label}`);
    if (!cond) process.exitCode = 1;
  };
  ok(wsOpts.includes('Acme'), 'le popup liste les workspaces');
  ok(st.recording && !st.demoId, "l'enregistrement démarre sans rien créer côté serveur");
  ok(badge, 'le badge REC est injecté dans la page');
  ok(status.steps === 1 && !status.lastError, 'un clic crée une capture locale');
  ok(
    !logDuring.some(
      (l) =>
        l.u.startsWith('/storage/') ||
        (l.m !== 'GET' && l.u.startsWith('/rest/v1/steps')) ||
        (l.m === 'POST' && l.u.startsWith('/rest/v1/demos')),
    ),
    'rien n’est envoyé pendant la capture',
  );
  ok(paused.paused && paused.steps === 1, 'la pause suspend la capture');
  ok(/Reprendre|Resume/.test(pauseLabel), 'bouton Reprendre affiché pendant la pause');
  for (const t of ['name', 'phone', 'email', 'nir', 'birthdate', 'address', 'zone'])
    ok(types.includes(t), `détection : ${t}`);
  ok(types.filter((t) => t === 'birthdate').length === 1, 'un rendez-vous n’est pas une date de naissance');
  ok(
    types.filter((t) => t === 'phone').length === 1 && types.filter((t) => t === 'nir').length === 1,
    'pas de doublon par libellé voisin',
  );
  ok(!/06 12|camille\.martin|DURAND|123 456/.test(excerpts), 'extraits masqués, jamais en clair');
  ok(
    unticked === 'false' && /ne sera pas floutée|ne seront pas floutées|will not be blurred/.test(warn),
    'faux positif décoché avec avertissement',
  );
  ok(
    !logBeforeSend.some((l) => l.u.startsWith('/storage/')),
    'rien n’est envoyé avant « Flouter et envoyer »',
  );
  ok(
    /demos(\/|%2F)22222222-2222-2222-2222-222222222222(\/|%2F)edit/.test(finalUrl),
    'après envoi : ouverture de l’éditeur',
  );
  ok(
    log.some((l) => l.u.startsWith('/storage/v1/object/captures/') && l.len > 1000),
    'la capture floutée (WebP) est téléversée',
  );
  const step = log.find((l) => l.m === 'POST' && l.u.startsWith('/rest/v1/steps'));
  const meta = step && JSON.parse(step.body).element_meta;
  ok(
    meta &&
      meta.pii.length >= 7 &&
      meta.pii
        .filter((p) => !p.blurred)
        .map((p) => p.type)
        .join() === 'address',
    'métadonnées : type, boîte et état de flou',
  );
  ok(
    meta && meta.pii.every((p) => Object.keys(p).sort().join() === 'blurred,manual,rect,type'),
    'métadonnées sans texte ni extrait',
  );
  // AGENT-01 (b) : éléments désignables relevés au clic, sans valeur de champ ni donnée personnelle
  const targets = (meta && meta.targets) || [];
  ok(
    targets.some((t) => t.label === 'Créer un projet' && t.role === 'button') &&
      targets.some((t) => t.label === 'Suivant' && t.role === 'link') &&
      targets.every((t) => /^t\d+$/.test(t.id) && t.rect.x >= 0 && t.rect.x + t.rect.w <= 1.0001) &&
      !JSON.stringify(targets).includes('secret'),
    `cibles relevées (${targets.map((t) => `${t.role} « ${t.label} »`).join(', ')})`,
  );
  const bodies = log.map((l) => l.body ?? '').join(' ');
  ok(
    !/06 12 34|camille\.martin@|DURAND|04 07 75|14\/02\/2007|Lilas/.test(bodies),
    'aucune valeur détectée dans le réseau',
  );
  ok(
    log.some((l) => l.u.startsWith('/rest/v1/hotspots') && l.body.includes('Créer un projet')),
    'le hotspot porte le libellé du bouton',
  );
  ok(
    !cancelled.recording &&
      log.filter((l) => l.u.startsWith('/storage/v1/object/captures/')).length === nUploadsBefore,
    'annuler efface les captures locales sans rien envoyer',
  );

  // A4 : aucune donnée repérée, l'envoi part seul (L60 §3). L'onglet de vérification ne dit plus « rien n'a
  // encore quitté votre navigateur » ni « aucune image n'est envoyée avant votre validation »
  const site = require('http').createServer((q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Page sans donnée</title></head><body><h1>Bienvenue</h1><button id="b">Continuer</button></body></html>',
    );
  });
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  for (const cas of ['envoi', 'echec', 'echec-apres']) {
    const ctx2 = await chromium.launchPersistentContext(
      require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'fd-ext-')),
      {
        headless: true,
        locale: 'fr-FR',
        channel: 'chromium',
        args: [
          `--disable-extensions-except=${require('path').resolve(__dirname, '../.output/chrome-mv3')}`,
          `--load-extension=${require('path').resolve(__dirname, '../.output/chrome-mv3')}`,
        ],
      },
    );
    // L'envoi dure assez pour lire l'écran pendant qu'il a lieu
    let envois = 0;
    await ctx2.route('**/rest/v1/steps**', async (route) => {
      await new Promise((r) => setTimeout(r, 2500));
      // Second cas : le serveur refuse l'étape, l'envoi automatique s'arrête
      if (
        route.request().method() === 'POST' &&
        // « echec-apres » : la première image arrive, la deuxième est refusée
        (cas === 'echec' || (cas === 'echec-apres' && ++envois > 1))
      )
        return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"panne"}' });
      return route.fallback();
    });
    let [sw2] = ctx2.serviceWorkers();
    if (!sw2) sw2 = await ctx2.waitForEvent('serviceworker');
    const page2 = await ctx2.newPage();
    await page2.goto(SITE);
    const popup2 = await ctx2.newPage();
    await popup2.goto(`chrome-extension://${sw2.url().split('/')[2]}/popup.html`);
    await popup2.fill('#email', 'a@b.c');
    await popup2.fill('#password', 'x');
    await popup2.click('button[form=login]');
    await popup2.waitForSelector('#setup:not([hidden])');
    const tab2 = await popup2.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
    await popup2.evaluate(
      (tabId) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: '11111111-1111-1111-1111-111111111111',
          title: 'Sans donnée',
          tabId,
        }),
      tab2,
    );
    await page2.bringToFront();
    await page2.waitForSelector('[data-fd-ui]');
    await page2.waitForTimeout(800);
    // Trois captures quand l'envoi doit pouvoir être arrêté en route, une seule pour le cas d'erreur
    for (let i = 0; i < (cas === 'echec' ? 1 : 3); i++) {
      await page2.click('#b', { delay: 100 });
      await page2.waitForTimeout(1800);
    }
    const review2P = ctx2.waitForEvent('page', (p) => p.url().includes('/review.html'));
    await popup2.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review2 = await review2P;
    await review2.waitForFunction(() => document.querySelector('#send')?.disabled, null, { timeout: 15000 });
    const auto = await review2.evaluate(() => ({
      sousTitre: document.querySelector('#subtitle').textContent.trim(),
      bandeau: document
        .querySelector('#summary')
        .textContent.replace(/\u00a0/g, ' ')
        .trim(),
      // Vraiment absente de l'écran, pas seulement marquée cachée
      mention: document.querySelector('#privacy').getBoundingClientRect().height === 0,
      bouton: document.querySelector('#send').textContent.trim(),
    }));
    if (cas !== 'envoi') {
      await review2.waitForSelector('#error:not([hidden])', { timeout: 30000 });
      const arret = await review2.evaluate(() => ({
        bandeau: document
          .querySelector('#summary')
          .textContent.replace(/\u00a0/g, ' ')
          .trim(),
        erreur: document.querySelector('#error-text').textContent.trim().length > 0,
        bouton: document.querySelector('#send').textContent.trim(),
        actif: !document.querySelector('#send').disabled,
        // Rien n'est parti : outils de nouveau actifs ; une image partie : ils restent inactifs
        outils:
          document.querySelector('#blur-all').getAttribute('aria-disabled') === 'true'
            ? 'inactifs'
            : 'actifs',
        mention: document.querySelector('#privacy').getBoundingClientRect().height > 0,
      }));
      ok(
        arret.bandeau ===
          (cas === 'echec'
            ? 'L’envoi s’est arrêté. Rien d’autre n’a été envoyé après l’erreur.'
            : 'L’envoi s’est arrêté après 1 image sur 3.') &&
          arret.erreur &&
          arret.bouton === 'Réessayer' &&
          arret.outils === (cas === 'echec' ? 'actifs' : 'inactifs') &&
          arret.mention === (cas === 'echec') &&
          arret.actif,
        `A4, envoi automatique arrêté par une erreur (${cas === 'echec' ? 'dès la première image' : 'après une image'}) : le bandeau le dit, l’erreur suit, bouton « Réessayer » (${JSON.stringify(arret)})`,
      );
      await ctx2.close();
      continue;
    }
    ok(
      auto.sousTitre === 'Sans donnée · 3 captures' &&
        auto.bandeau === 'Aucune donnée personnelle repérée : l’envoi a commencé.' &&
        auto.mention &&
        /^Envoi/.test(auto.bouton),
      `A4, envoi automatique : plus de « rien n’a encore quitté votre navigateur », le bandeau dit que l’envoi a commencé (${JSON.stringify(auto)})`,
    );
    // A4-b : pendant l'envoi automatique, les outils sont inactifs et l'auteur peut arrêter l'envoi
    const outils = await review2.evaluate(() => ({
      flouter: document.querySelector('#blur-all').getAttribute('aria-disabled'),
      cadres: [...document.querySelectorAll('#caps-list [data-frame]')].every(
        (b) => b.getAttribute('aria-disabled') === 'true',
      ),
      aide: document
        .querySelector('#add-hint')
        .textContent.replace(/\u00a0/g, ' ')
        .trim(),
      arreter: document.querySelector('#cancel').textContent.trim(),
      actif: !document.querySelector('#cancel').disabled,
    }));
    ok(
      outils.flouter === 'true' &&
        outils.cadres &&
        outils.aide ===
          'L’envoi est en cours : les captures ne peuvent plus être modifiées ici. Vous pourrez les reprendre dans l’éditeur.' &&
        outils.arreter === 'Arrêter l’envoi' &&
        outils.actif,
      `A4-b, pendant l’envoi automatique : outils inactifs, ligne d’aide, « Arrêter l’envoi » (${JSON.stringify(outils)})`,
    );
    // Tracer une zone ne fait plus rien
    const boite = await review2.locator('#stage').boundingBox();
    await review2.mouse.move(boite.x + 40, boite.y + 40);
    await review2.mouse.down();
    await review2.mouse.move(boite.x + 200, boite.y + 160);
    await review2.mouse.up();
    const zones = await review2.locator('#stage .rv-zone, #stage .rv-draft').count();
    ok(zones === 0, `A4-b : glisser sur la capture ne trace plus de zone (${zones})`);
    await review2.click('#cancel');
    await review2.waitForFunction(() => !document.querySelector('#send').disabled, null, { timeout: 30000 });
    const stop = await review2.evaluate(() => ({
      bandeau: document
        .querySelector('#summary')
        .textContent.replace(/\u00a0/g, ' ')
        .trim(),
      erreur: !document.querySelector('#error').hidden,
      bouton: document.querySelector('#send').textContent.trim(),
      annuler: document.querySelector('#cancel').textContent.trim(),
      url: location.href.includes('/review.html'),
      outils: document.querySelector('#blur-all').getAttribute('aria-disabled'),
    }));
    ok(
      /^Vous avez arrêté l’envoi après [12] images? sur 3\.$/.test(stop.bandeau) &&
        !stop.erreur &&
        stop.bouton === 'Reprendre l’envoi' &&
        stop.annuler === 'Annuler la capture' &&
        stop.outils === 'true' &&
        stop.url,
      `A4-b, « Arrêter l’envoi » : l’envoi s’arrête après l’image en cours, sans erreur, « Reprendre l’envoi », outils toujours inactifs (${JSON.stringify(stop)})`,
    );
    await ctx2.close();
  }
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
