/**
 * Une erreur technique n'est jamais affichée telle quelle (D5, 100 % français), dans le popup et à la
 * vérification des captures, contre le faux Supabase.
 * Les réponses du serveur sont remplacées par le test (aucune donnée réelle) :
 *  1. connexion refusée (« Invalid login credentials ») : « E-mail ou mot de passe incorrect. » ;
 *  2. adresse non confirmée (« Email not confirmed ») : phrase française ;
 *  3. erreur inconnue du serveur : phrase française de repli, pas le texte du serveur ;
 *  4. réseau coupé à la connexion : « Connexion impossible », phrase française ;
 *  5. démarrage refusé par Chrome (message « activeTab » en anglais) : bandeau « Cette page ne peut pas être
 *     capturée », role=alert ;
 *  6. dernière erreur du service en anglais, lue à l'ouverture du popup : phrase française ;
 *  7. vérification des captures : le serveur refuse l'envoi faute de droits (message en anglais) : la phrase
 *     française dit la cause (docs/ux/specs/extension-echecs.md, D3 ; avant : « L'envoi a échoué. Réessayez. »,
 *     faux puisque réessayer n'y change rien), icône circle-alert, role=alert, « Masquer et envoyer » redevient
 *     disponible, les captures restent.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1).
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
/** Mots qui trahissent un message technique resté en anglais. */
const ENGLISH =
  /\b(invalid|credentials|not confirmed|failed|fetch|extension has|permission|cannot|unexpected|error)\b/i;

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
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.waitForSelector('#login:not([hidden])');

  const banner = async () => {
    await popup.waitForSelector('#error:not([hidden])');
    return {
      title: (await popup.locator('#error-title').innerText()).trim(),
      text: (await popup.locator('#error-text').innerText()).trim(),
      retry: await popup.locator('#error-retry').isVisible(),
      role: await popup.locator('#error').getAttribute('role'),
    };
  };
  const login = async () => {
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'camille@acme.example');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
  };
  const TOKEN = '**/auth/v1/token**';
  const refuse = (status, body) =>
    popup.route(TOKEN, (r) =>
      r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }),
    );

  // 1. Connexion refusée
  await refuse(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
  await login();
  let b = await banner();
  ok(
    b.text === 'E\u2011mail ou mot de passe incorrect.' && b.role === 'alert',
    `connexion refusée : « E-mail ou mot de passe incorrect. » (${JSON.stringify(b)})`,
  );
  await popup.unroute(TOKEN);

  // 2. Adresse non confirmée
  await refuse(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
  await login();
  b = await banner();
  ok(
    b.text ===
      'Votre adresse e\u2011mail n’est pas encore confirmée. Ouvrez le lien de l’e\u2011mail de confirmation, puis reconnectez-vous.' &&
      !ENGLISH.test(b.text),
    `adresse non confirmée : phrase française (${b.text})`,
  );
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/erreur-connexion.png` });
  await popup.unroute(TOKEN);

  // 3. Erreur inconnue du serveur
  await refuse(500, { code: 500, msg: 'Unexpected failure, please check server logs for more information' });
  await login();
  b = await banner();
  ok(
    b.text === 'La connexion a échoué. Réessayez dans un instant.' && !ENGLISH.test(b.text),
    `erreur inconnue : phrase de repli, pas le texte du serveur (${b.text})`,
  );
  await popup.unroute(TOKEN);

  // 4. Réseau coupé
  await popup.route(TOKEN, (r) => r.abort('internetdisconnected'));
  await login();
  b = await banner();
  ok(
    b.title === 'Connexion impossible' && /puis réessayez\.$/.test(b.text) && !ENGLISH.test(b.text),
    `réseau coupé : « Connexion impossible », phrase française (${JSON.stringify(b)})`,
  );
  await popup.unroute(TOKEN);

  // Connexion réussie (faux Supabase)
  await login();
  await popup.waitForSelector('#setup:not([hidden])');

  // 5. Démarrage vidéo depuis un popup ouvert en onglet : Chrome refuse le flux avec un message en anglais
  const page = await ctx.newPage();
  await page.goto('http://localhost:54400/page');
  await page.bringToFront();
  await popup.reload();
  await popup.waitForSelector('#modes .mode');
  await popup.click('#modes [data-mode="video"]');
  await popup.waitForSelector('#mv-start');
  await popup.click('#mv-start');
  b = await banner();
  ok(
    b.title === 'Cette page ne peut pas être capturée' &&
      b.text.startsWith('Ouvrez la page à capturer.') &&
      !ENGLISH.test(`${b.title} ${b.text}`) &&
      b.role === 'alert',
    `démarrage refusé par Chrome : bandeau en français (${JSON.stringify(b)})`,
  );
  if (SHOTS) await popup.screenshot({ path: `${SHOTS}/erreur-demarrage.png` });
  // « Réessayer » efface ce bandeau (la page, elle, peut être capturée) et laisse la vue du mode
  await popup.click('#error-retry');
  await popup.waitForTimeout(300);
  ok(
    (await popup.locator('#error').isHidden()) && (await popup.locator('#mv-start').isVisible()),
    '« Réessayer » efface le bandeau, la vue du mode reste',
  );

  // 6. Dernière erreur du service, en anglais, lue à l'ouverture du popup
  // L'état d'enregistrement vit dans storage.session (lib/recordingState.ts), écrit ici depuis le service
  await sw.evaluate(() =>
    chrome.storage.session.set({
      'fd.recording': { recording: false, lastError: 'TypeError: Unexpected token < in JSON at position 0' },
    }),
  );
  await popup.reload();
  await popup.waitForSelector('#modes .mode');
  const st = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  b = await banner().catch(() => null);
  ok(
    /Unexpected token/.test(st.lastError ?? '') &&
      !!b &&
      b.text.startsWith('La capture n’a pas démarré.') &&
      !ENGLISH.test(b.text),
    `dernière erreur du service en anglais : phrase française (état : ${st.lastError} ; bandeau : ${JSON.stringify(b)})`,
  );

  // 7. Vérification des captures : le serveur refuse l'envoi avec un message en anglais
  await sw.evaluate(() => chrome.storage.session.remove('fd.recording'));
  const tabId = await popup.evaluate(
    async () => (await chrome.tabs.query({ url: 'http://localhost:54400/*' }))[0].id,
  );
  await popup.evaluate(
    (tabId) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: '11111111-1111-1111-1111-111111111111',
        title: 'Erreurs',
        tabId,
      }),
    tabId,
  );
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]');
  await page.waitForTimeout(800);
  await page.click('#go');
  await page.waitForTimeout(2500);
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#send:not([disabled])', { timeout: 30000 });
  await review.route('**/rest/v1/**', (r) =>
    r.request().method() === 'GET'
      ? r.fallback()
      : r.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({
            code: '42501',
            message: 'new row violates row-level security policy for table "demos"',
          }),
        }),
  );
  await review.route('**/storage/v1/**', (r) =>
    r.fulfill({
      status: 403,
      contentType: 'application/json',
      body: JSON.stringify({
        statusCode: '403',
        error: 'Unauthorized',
        message: 'new row violates row-level security policy',
      }),
    }),
  );
  await review.click('#send');
  await review.waitForSelector('#send-err:not([hidden])', { timeout: 30000 });
  const said = (await review.locator('#send-err > span').innerText()).trim();
  ok(
    /^Vous ne pouvez plus créer de démo dans l’espace «\sAcme\s»\. Rien n’a été envoyé\s: vos captures restent dans ce navigateur\. Demandez l’accès à un administrateur de l’espace, puis renvoyez\.$/.test(
      said,
    ) &&
      !ENGLISH.test(said) &&
      !/row-level|policy/i.test(said) &&
      (await review.locator('#send-err').getAttribute('role')) === 'alert' &&
      // Icône circle-alert devant le texte : l'erreur ne repose pas sur la couleur seule
      (await review.locator('#send-err > svg:first-child').isVisible()) &&
      (await review.locator('#send').isEnabled()),
    `vérification des captures, envoi refusé : phrase française, icône circle-alert, bouton de nouveau disponible (${said})`,
  );
  if (SHOTS) await review.screenshot({ path: `${SHOTS}/erreur-envoi.png` });
  await ctx.close();
})();
