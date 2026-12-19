/**
 * Popup : une erreur technique n'est jamais affichée telle quelle (D5, 100 % français), contre le faux Supabase.
 * Les réponses du serveur sont remplacées par le test (aucune donnée réelle) :
 *  1. connexion refusée (« Invalid login credentials ») : « E-mail ou mot de passe incorrect. » ;
 *  2. adresse non confirmée (« Email not confirmed ») : phrase française ;
 *  3. erreur inconnue du serveur : phrase française de repli, pas le texte du serveur ;
 *  4. réseau coupé à la connexion : « Connexion impossible », phrase française ;
 *  5. démarrage refusé par Chrome (message « activeTab » en anglais) : bandeau « Cette page ne peut pas être
 *     capturée », role=alert ;
 *  6. dernière erreur du service en anglais, lue à l'ouverture du popup : phrase française.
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
    b.text === 'E-mail ou mot de passe incorrect.' && b.role === 'alert',
    `connexion refusée : « E-mail ou mot de passe incorrect. » (${JSON.stringify(b)})`,
  );
  await popup.unroute(TOKEN);

  // 2. Adresse non confirmée
  await refuse(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
  await login();
  b = await banner();
  ok(
    /adresse e-mail n’est pas encore confirmée/.test(b.text) && !ENGLISH.test(b.text),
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
  await ctx.close();
})();
