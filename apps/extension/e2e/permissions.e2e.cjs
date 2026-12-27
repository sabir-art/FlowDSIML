/**
 * EXT-STORE : build publié (sans WXT_E2E), sans accès aux sites dans le manifeste. Au clic sur « Démarrer »,
 * le popup montre un seul encart (r078) avant toute demande de Chrome : « Continuer » ouvre la fenêtre de Chrome
 * (réponse simulée) ; un refus propose « Démarrer sur cette page », un accord démarre la capture sans second clic.
 * « Capturer seulement cette page » démarre sur la seule page de départ. Rien n'est demandé à l'ouverture.
 * Usage :
 *   node e2e/mock-supabase.cjs &
 *   WXT_SUPABASE_URL=http://localhost:54400 WXT_SUPABASE_ANON_KEY=anon pnpm build
 *   node e2e/permissions.e2e.cjs
 */
const { chromium } = require('playwright');
const ui = require('./popup-ui.cjs');
const fs = require('fs');
const os = require('os');
const path = require('path');

let failed = 0;
const ok = (c, m) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${m}`);
  if (!c) failed++;
};

/**
 * Issue d'un démarrage. Dans ce banc, Chromium sans écran ne donne pas le vrai droit d'accès à la page (ni le
 * clic sur l'icône, ni la fenêtre de Chrome, dont la réponse est simulée) : la barre ne peut pas y être posée.
 * Depuis r109 (constat 9), l'extension ne reste alors plus « en cours » sans rien dire : elle l'annonce et revient
 * au choix du mode. Dans un vrai Chrome, l'accès est donné et la capture démarre : les deux issues sont admises,
 * jamais « rien ».
 */
const SAID = 'La capture n’a pas démarré. Rechargez la page à capturer, puis réessayez.';
let started = async () => 'rien';

(async () => {
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const manifest = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  ok(!manifest.host_permissions, 'manifeste : aucun accès obligatoire aux sites');
  ok(
    JSON.stringify(manifest.optional_host_permissions) === JSON.stringify(['<all_urls>']),
    'manifeste : accès aux sites facultatif',
  );
  ok(
    manifest.name === 'TutoClick Capture' && manifest.description.length <= 132,
    'manifeste : nom et résumé',
  );
  ok(!manifest.permissions.includes('debugger'), 'manifeste : pas de debugger (option B)');

  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-'));
  const lancer = () =>
    chromium.launchPersistentContext(profil, {
      headless: true,
      locale: 'fr-FR',
      channel: 'chromium',
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
    });
  /**
   * Adresses des onglets ouverts sur la page de l'app qui présente l'extension, lues par l'extension elle-même
   * (aucune app ne répond à cette adresse dans ce banc : Playwright n'y voit qu'une page d'erreur).
   */
  const bienvenue = async (c, id, ms) => {
    const t = await c.newPage();
    await t.goto(`chrome-extension://${id}/popup.html`);
    const lire = () =>
      t.evaluate(() =>
        chrome.tabs
          .query({})
          .then((l) => l.map((x) => x.url || x.pendingUrl || '').filter((u) => /\/#\/extension$/.test(u))),
      );
    const t0 = Date.now();
    let vus = await lire();
    while (Date.now() - t0 < ms && !vus.length) {
      await new Promise((r) => setTimeout(r, 200));
      vus = await lire();
    }
    await t.close();
    return vus;
  };
  const ctx = await lancer();
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  // 0.4.25 : à la première installation, la page de l'app qui présente l'extension s'ouvre, une seule fois
  const accueil = await bienvenue(ctx, extId, 8000);
  ok(
    accueil.length === 1,
    `première installation : un onglet s’ouvre sur la page de l’app qui présente l’extension (${accueil.join(', ') || 'aucun'})`,
  );
  // Refermé pour la suite : le popup des contrôles suivants lit l'onglet actif
  for (const p of ctx.pages()) if (p.url().startsWith('chrome-error:')) await p.close();
  const popup = await ctx.newPage();
  started = async () => {
    const t0 = Date.now();
    while (Date.now() - t0 < 15000) {
      if (await popup.locator('#recording:not([hidden])').isVisible()) return 'capture en cours';
      if (
        (await popup.locator('#error').isVisible()) &&
        (await popup.locator('#error-text').innerText()).trim() === SAID &&
        (await popup.locator('#modes .mode').count()) === 4
      )
        return 'barre refusée, annoncée';
      await popup.waitForTimeout(200);
    }
    return 'rien';
  };
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.waitForFunction(() => /Acme/.test(document.getElementById('dest-text').textContent));
  ok((await popup.locator('#dest-text').innerText()) === 'Dans Acme · Nouvelle démo', 'popup : destination');
  ok(
    (await popup.locator('#perm').isHidden()) && (await popup.locator('#modes .mode').count()) === 4,
    'rien demandé à l’ouverture',
  );

  // Option B : taille « Mobile » visible, désactivée, « Bientôt » ; taille par la fenêtre
  await ui.openPrefs(popup);
  const mobile = popup.locator('#size [data-value=mobile]');
  ok(
    (await mobile.isVisible()) &&
      (await mobile.getAttribute('aria-disabled')) === 'true' &&
      (await mobile.getAttribute('title')) === 'Bientôt',
    'taille « Mobile » : visible, désactivée, « Bientôt »',
  );
  await mobile.click({ force: true });
  ok(
    (await popup.locator('#size [aria-checked=true]').getAttribute('data-value')) === 'current',
    'taille « Mobile » : ne se choisit pas',
  );
  ok(
    /La fenêtre est redimensionnée le temps de la capture/.test(await popup.locator('#size-h').innerText()),
    'taille de l’onglet : par la fenêtre',
  );
  await popup.click('#settings-back');
  // Comme dans le vrai popup, l'onglet actif est la page à capturer (sinon « Démarrer » est désactivé)
  const target = await ctx.newPage();
  await target.goto('http://localhost:54400/page');
  await target.bringToFront();
  await popup.evaluate(() => document.getElementById('error-retry').click());
  await popup.waitForSelector('#modes .mode[data-mode=html]:not([aria-disabled])');
  await popup.click('#modes [data-mode=html]');
  // Retours 0.3.3 §2 : le clic ouvre la vue du mode ; « Démarrer la capture » lance
  await popup.click('#mv-start');
  // Premier choix de HTML : la mention d'autorisation, puis l'encart r078 (un seul, une seule décision)
  await popup.click('#notice-ok');
  await popup.locator('#perm').waitFor();
  const card = async () =>
    popup.evaluate(() => {
      const v = (id) => !document.getElementById(id).hidden;
      return {
        role: document.getElementById('perm').getAttribute('role'),
        title: document.getElementById('perm-t').textContent,
        why: v('perm-why') ? document.getElementById('perm-why').textContent : '',
        steps: v('perm-steps')
          ? [...document.querySelectorAll('#perm-steps li')].map((l) => l.textContent)
          : [],
        btns: v('perm-btns')
          ? [...document.querySelectorAll('#perm-btns button')].map((b) => b.textContent)
          : [],
        foot: v('perm-foot') ? document.getElementById('perm-foot').textContent : '',
        focus: document.activeElement?.id,
        setup: v('pp-body'),
        feet: ['foot-setup', 'foot-mode'].some(v),
      };
    });
  const a = await card();
  ok(
    a.role === 'alertdialog' &&
      a.title === 'La capture n’a pas encore démarré' &&
      a.why ===
        'Pour suivre vos clics quand vous changez de page, Chrome doit autoriser TutoClick à lire les pages de ce site.' &&
      a.steps.join('|') ===
        '1Cliquez sur «\u00a0Continuer\u00a0», puis sur «\u00a0Autoriser\u00a0» dans la fenêtre de Chrome.|2La capture démarre toute seule. Vous n’avez pas à recliquer sur «\u00a0Démarrer\u00a0».' &&
      a.btns.join('|') === 'Continuer|Capturer seulement cette page' &&
      a.foot === 'Rien n’est lu en dehors d’une capture, et rien n’est envoyé avant votre vérification.' &&
      a.focus === 'perm-allow' &&
      !a.setup &&
      !a.feet,
    `r078 : un seul encart (alertdialog) qui remplace la vue du mode, focus sur « Continuer » (${JSON.stringify(a)})`,
  );
  const SHOTS = process.env.SHOTS_DIR;
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/r078-1-autorisation.png` });
  const native = await popup
    .locator('#perm button')
    .evaluateAll(
      (bs) =>
        bs.filter(
          (b) =>
            /outset|inset/.test(getComputedStyle(b).borderTopStyle) ||
            getComputedStyle(b).backgroundColor === 'rgb(239, 239, 239)',
        ).length,
    );
  ok(native === 0, 'encart : aucun bouton natif');
  ok(
    !!(await sw.evaluate(
      async () => (await chrome.storage.local.get('fd.pendingStart'))['fd.pendingStart']?.req?.tabId,
    )),
    'r078 : la capture attendue est posée pour le service avant la fenêtre de Chrome',
  );
  // La fenêtre de Chrome ne s'affiche pas sans écran : sa réponse est simulée (refus, puis accord)
  const answer = (yes) =>
    popup.evaluate((y) => {
      chrome.permissions.request = () => Promise.resolve(y);
    }, yes);
  await answer(false);
  await popup.click('#perm-allow');
  await popup.waitForFunction(() => document.getElementById('perm').dataset.state === 'denied');
  const b = await card();
  ok(
    b.title === 'Chrome n’a pas donné l’autorisation' &&
      b.why ===
        'La capture n’a pas démarré. Vous pouvez la démarrer quand même\u00a0: elle restera sur cette page et ne suivra pas les autres pages du site.' &&
      b.btns.join('|') === 'Démarrer sur cette page|Redemander l’autorisation' &&
      b.steps.length === 0 &&
      b.focus === 'perm-allow',
    `r078 : refus de Chrome, encart « Chrome n’a pas donné l’autorisation » (${JSON.stringify(b)})`,
  );
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/r078-2-refus.png` });
  // Accord au second essai : « Démarrage… » puis la capture démarre sans autre clic
  await answer(true);
  await popup.evaluate(() => {
    window.__seen = [];
    new MutationObserver(() => {
      const f = document.getElementById('foot-perm');
      if (!f.hidden)
        window.__seen.push(
          `${document.getElementById('perm-t').textContent}|${f.textContent.trim()}|${document.getElementById('perm-busy').getAttribute('aria-busy')}|${[...document.querySelectorAll('#perm-steps li')].map((l) => l.className + ':' + l.textContent).join('/')}`,
        );
    }).observe(document.body, { subtree: true, attributes: true, childList: true });
  });
  await popup.click('#perm-later');
  const started1 = await started();
  const seen = await popup.evaluate(() => window.__seen);
  ok(
    seen.includes(
      'Autorisation accordée|Démarrage…|true|done:✓Chrome a autorisé TutoClick sur ce site./:2La capture démarre…',
    ),
    `r078 : accord de Chrome, « Autorisation accordée » et « Démarrage… » (aria-busy) (${seen[0]})`,
  );
  const st = await sw.evaluate(async () => ({
    pending: !!(await chrome.storage.local.get('fd.pendingStart'))['fd.pendingStart'],
  }));
  ok(
    (await popup.locator('#perm').isHidden()) && !st.pending,
    'r078 : la capture démarre sans second clic sur « Démarrer » ; plus de capture attendue',
  );
  // Annuler (si la capture tourne), puis « Capturer seulement cette page » : démarre tout de suite, sans
  // suivre les autres pages
  if (started1 === 'capture en cours') {
    await popup.click('#cancel');
    await popup.click('#cancel-yes');
  }
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.evaluate(() => document.getElementById('error-retry').click());
  // La vue du mode peut être restée ouverte (liste des modes masquée) : le mode doit être disponible, affiché ou non
  await popup.waitForSelector('#modes .mode[data-mode=html]:not([aria-disabled])', { state: 'attached' });
  if (await popup.locator('#foot-mode').isHidden()) await popup.click('#modes [data-mode=html]');
  await popup.click('#mv-start');
  await popup.locator('#perm:not([hidden])').waitFor();
  await popup.click('#perm-later');
  const started2 = await started();
  ok(
    started1 !== 'rien' && started2 !== 'rien',
    `le démarrage est bien tenté dans les deux cas, sans état en l’air (accord : ${started1} ; page seule : ${started2})`,
  );
  ok(
    (await popup.locator('#perm-denied-text').textContent()) ===
      'La capture reste sur la page ouverte au démarrage.',
    '« Capturer seulement cette page » : démarre sur la page de départ, explication sous les modes',
  );
  await ctx.close();
  // Navigateur relancé sur le même profil : ce n'est plus une installation, rien ne s'ouvre
  const ctx2 = await lancer();
  let [sw2] = ctx2.serviceWorkers();
  if (!sw2) sw2 = await ctx2.waitForEvent('serviceworker');
  const encore = await bienvenue(ctx2, sw2.url().split('/')[2], 4000);
  ok(!encore.length, `navigateur relancé : la page ne se rouvre pas (${encore.length} onglet)`);
  await ctx2.close();
  console.log(failed ? `${failed} échec(s)` : 'tout est vert');
  process.exitCode = failed ? 1 : 0;
})();
