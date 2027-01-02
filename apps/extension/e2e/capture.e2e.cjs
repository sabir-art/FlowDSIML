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
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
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
    console.log('# erreur d’envoi :', finalUrl, await review.textContent('#send-err').catch(() => '?'));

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
    unticked === 'false' && /ne sera pas masquée|ne seront pas masquées/.test(warn),
    'faux positif décoché avec avertissement',
  );
  ok(
    !logBeforeSend.some((l) => l.u.startsWith('/storage/')),
    'rien n’est envoyé avant « Masquer et envoyer »',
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

  // Page sans aucune donnée personnelle (servie par le test)
  const site = require('http').createServer((q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(
      '<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Page sans donnée</title></head><body><h1>Bienvenue</h1><button id="b">Continuer</button></body></html>',
    );
  });
  await new Promise((r) => site.listen(0, r));
  const SITE = `http://localhost:${site.address().port}`;
  // 0.4.25 (spec extension-0425-nouvel-utilisateur, P2-1, P3-6, P3-8) : sans donnée repérée, rien ne part seul.
  // La vérification s'ouvre au premier plan, dit qu'il n'y a rien à masquer, et attend « Envoyer ».
  {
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
    let [sw2] = ctx2.serviceWorkers();
    if (!sw2) sw2 = await ctx2.waitForEvent('serviceworker');
    const page2 = await ctx2.newPage();
    await page2.goto(SITE);
    const popup2 = await ctx2.newPage();
    await popup2.goto(`chrome-extension://${sw2.url().split('/')[2]}/popup.html`);
    await popup2
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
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
    for (let i = 0; i < 3; i++) {
      await page2.click('#b', { delay: 100 });
      await page2.waitForTimeout(1800);
    }
    const avant = (await getLog()).length;
    const review2P = ctx2.waitForEvent('page', (p) => p.url().includes('/review.html'));
    await popup2.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const review2 = await review2P;
    await review2.waitForSelector('#state.is-done');
    // Le temps qu'un envoi automatique serait parti (il partait dès l'analyse finie)
    await review2.waitForTimeout(4000);
    const vu = await review2.evaluate(() => ({
      premierPlan: document.visibilityState,
      sousTitre: document
        .querySelector('#subtitle')
        .textContent.replace(/\u00a0/g, ' ')
        .trim(),
      bandeau: document
        .querySelector('#summary')
        .textContent.replace(/[\u00a0\u202f]/g, ' ')
        .trim(),
      bouton: document.querySelector('#send').textContent.trim(),
      actif: !document.querySelector('#send').disabled,
      legende: document.querySelector('#legend').getBoundingClientRect().height > 0,
      outils: document.querySelector('#blur-all').getAttribute('aria-disabled'),
      annuler: document.querySelector('#cancel').textContent.trim(),
    }));
    const partis = (await getLog())
      .slice(avant)
      .filter((l) => l.m !== 'GET' && /\/(rest\/v1\/(demos|steps|hotspots)|storage\/v1\/object)/.test(l.u));
    ok(
      vu.premierPlan === 'visible' &&
        vu.sousTitre === 'Sans donnée · 3 captures · rien n’a encore quitté votre navigateur' &&
        vu.bandeau === 'Aucune donnée repérée. Vérifiez vos captures, puis envoyez-les.' &&
        vu.bouton === 'Envoyer 3 captures' &&
        vu.actif &&
        vu.outils !== 'true' &&
        vu.annuler === 'Supprimer la capture',
      `0.4.25, sans donnée repérée : la vérification attend « Envoyer 3 captures », outils actifs (${JSON.stringify(vu)})`,
    );
    ok(
      partis.length === 0,
      `0.4.25 : rien n’est parti sans clic, 4 s après l’analyse (${partis.length} écriture${partis.length > 1 ? 's' : ''} : ${partis
        .slice(0, 3)
        .map((l) => `${l.m} ${l.u.slice(0, 40)}`)
        .join(', ')})`,
    );
    ok(
      !vu.legende,
      '0.4.25 (P3-8) : la légende des masques est absente tant que rien n’est détecté ni tracé',
    );
    // Une zone tracée à la main : la légende revient
    const boite = await review2.locator('#stage').boundingBox();
    await review2.mouse.move(boite.x + 40, boite.y + 40);
    await review2.mouse.down();
    await review2.mouse.move(boite.x + 200, boite.y + 160, { steps: 4 });
    await review2.mouse.up();
    await review2
      .waitForFunction(() => document.querySelector('#legend').getBoundingClientRect().height > 0, null, {
        timeout: 5000,
      })
      .catch(() => undefined);
    const apres = await review2.evaluate(() => ({
      legende: document.querySelector('#legend').getBoundingClientRect().height > 0,
      zones: document.querySelectorAll('#stage .rv-zone').length,
      bouton: document.querySelector('#send').textContent.trim(),
    }));
    ok(
      apres.legende && apres.zones === 1 && apres.bouton === 'Masquer et envoyer 3 captures',
      `0.4.25 (P3-8) : une zone tracée, la légende revient et le bouton dit « Masquer et envoyer » (${JSON.stringify(apres)})`,
    );
    // Revue des parcours (PX-01) : dès le clic, le bouton dit que l'envoi se prépare, sans pâlir. Le dépôt des images
    // est retenu 1 s pour que l'état de départ soit lu
    await review2.context().route('**/storage/v1/object/**', async (route) => {
      await new Promise((r) => setTimeout(r, 1000));
      await route.continue();
    });
    const principal = await review2.evaluate(
      () => getComputedStyle(document.getElementById('send')).backgroundColor,
    );
    await review2.click('#send');
    await review2.waitForTimeout(250);
    const depart = await review2.evaluate(() => {
      const b = document.getElementById('send');
      return {
        occupe: b.getAttribute('aria-busy'),
        inactif: b.disabled,
        texte: b.textContent.replace(/\s+/g, ' ').trim(),
        fond: getComputedStyle(b).backgroundColor,
        opacite: getComputedStyle(b).opacity,
        roue: !!b.querySelector('.rv-send-spin svg'),
      };
    });
    ok(
      depart.occupe === 'true' &&
        !depart.inactif &&
        /^(Préparation de l’envoi…|Envoi \d sur 3…)$/.test(depart.texte) &&
        depart.fond === principal &&
        depart.opacite === '1' &&
        depart.roue,
      `PX-01 : dans les 300 ms après le clic, le bouton est occupé (aria-busy), pas inactif, garde sa couleur, montre une roue et dit où il en est (${JSON.stringify(depart)})`,
    );
    // Un second clic pendant l'envoi est ignoré : un seul envoi part
    await review2.click('#send', { force: true }).catch(() => undefined);
    await review2.waitForURL(/22222222-2222-2222-2222-222222222222/, { timeout: 30000 }).catch(() => {});
    await review2.context().unrouteAll({ behavior: 'wait' });
    ok(
      review2.url().includes('22222222-2222-2222-2222-222222222222'),
      `0.4.25 : « Envoyer » envoie et ouvre l’éditeur (${review2.url().slice(0, 80)})`,
    );
    // 0.4.25 (P3-7) : au retour sur l'accueil du popup, la démo envoyée se rouvre d'un clic
    const ext2 = sw2.url().split('/')[2];
    const encart = async () => {
      await page2.bringToFront();
      await popup2.goto(`chrome-extension://${ext2}/popup.html`);
      await popup2.waitForSelector('#setup:not([hidden])');
      await popup2.waitForTimeout(600);
      return popup2.evaluate(() => {
        const e = document.getElementById('sent');
        return {
          vu: e.getBoundingClientRect().height > 0,
          texte: e.textContent.replace(/\s+/g, ' ').trim(),
          lien: document.getElementById('sent-open').getAttribute('href'),
          role: e.getAttribute('role'),
          fermer: document.getElementById('sent-close').getAttribute('aria-label'),
        };
      });
    };
    const e1 = await encart();
    ok(
      e1.vu &&
        e1.texte === 'Démo envoyée : Sans donnée · Ouvrir dans TutoClick' &&
        /\/#\/demos\/22222222-2222-2222-2222-222222222222\/edit$/.test(e1.lien) &&
        e1.role === 'status' &&
        e1.fermer === 'Fermer',
      `0.4.25 (P3-7) : accueil du popup après l’envoi, « Démo envoyée : … · Ouvrir dans TutoClick » (${JSON.stringify(e1)})`,
    );
    await popup2.click('#sent-close');
    const e2 = await encart();
    ok(!e2.vu, `0.4.25 (P3-7) : la croix « Fermer » retire l’encart, il ne revient pas (${e2.vu})`);
    // Il disparaît aussi à la capture suivante
    await popup2.evaluate(() =>
      chrome.storage.local.set({
        'fd.lastSent': { demoId: '22222222-2222-2222-2222-222222222222', title: 'Sans donnée', userId: 'x' },
      }),
    );
    const autre = await encart();
    await popup2.evaluate(async () => {
      const u = JSON.parse(
        Object.entries(await chrome.storage.local.get(null)).find(([k]) => /^sb-.*-auth-token$/.test(k))[1],
      );
      await chrome.storage.local.set({
        'fd.lastSent': {
          demoId: '22222222-2222-2222-2222-222222222222',
          title: 'Sans donnée',
          userId: u.user.id,
        },
      });
    });
    const revenu = await encart();
    await popup2.evaluate(
      (tabId) =>
        chrome.runtime.sendMessage({
          type: 'fd:start',
          workspaceId: '11111111-1111-1111-1111-111111111111',
          title: 'Suivante',
          tabId,
        }),
      tab2,
    );
    const garde = await popup2.evaluate(() =>
      chrome.storage.local.get('fd.lastSent').then((r) => r['fd.lastSent']),
    );
    ok(
      !autre.vu && revenu.vu && garde === undefined,
      `0.4.25 (P3-7) : l’encart n’est montré qu’au compte qui a envoyé, et s’efface à la capture suivante (autre compte : ${autre.vu}, même compte : ${revenu.vu}, après démarrage : ${JSON.stringify(garde)})`,
    );
    await popup2.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
    await ctx2.close();
  }
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
