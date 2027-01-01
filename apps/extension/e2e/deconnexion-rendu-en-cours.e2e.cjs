/**
 * « Se déconnecter » pendant que le popup refait son affichage (session rafraîchie au même moment) :
 * la déconnexion est voulue, le popup ne dit donc PAS « Votre session TutoClick a été fermée ».
 *  1. Déconnexion simple : écran de connexion, aucun bandeau.
 *  2. La session est réécrite (rafraîchissement du jeton) pendant que le serveur traite la déconnexion :
 *     écran de connexion, aucun bandeau.
 *  3. Rouvert ensuite, le popup ne dit toujours rien : le repère « connecté » n'est pas resté posé.
 *  4. Déconnexion pendant que l'accueil finit de s'afficher (ses lectures sont retenues) : aucun bandeau de
 *     l'accueil n'arrive sur l'écran de connexion.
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

  const connecter = async () => {
    await popup.waitForSelector('#login:not([hidden])');
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
    await popup.waitForSelector('#setup:not([hidden])');
  };
  const bandeau = async () =>
    (await popup.locator('#error').isHidden())
      ? ''
      : ((await popup.locator('#error-text').textContent()) ?? '').trim();
  const repere = () =>
    popup.evaluate(async () => (await chrome.storage.local.get('fd.signedIn'))['fd.signedIn']);

  // 1. Déconnexion simple
  await connecter();
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  ok((await bandeau()) === '', `déconnexion simple : aucun bandeau (${await bandeau()})`);

  // 2. La session est réécrite pendant que le serveur traite la déconnexion (réponse retenue 800 ms)
  await connecter();
  await ctx.route('**/auth/v1/logout*', async (route) => {
    await new Promise((r) => setTimeout(r, 800));
    await route.continue();
  });
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForTimeout(150);
  const reecrite = await popup.evaluate(async () => {
    const tout = await chrome.storage.local.get(null);
    const cle = Object.keys(tout).find((k) => /^sb-.*-auth-token$/.test(k));
    if (!cle) return false;
    // Comme un rafraîchissement : même session, date d'expiration repoussée d'une seconde
    const brut = tout[cle];
    const session = typeof brut === 'string' ? JSON.parse(brut) : { ...brut };
    session.expires_at = (session.expires_at ?? 0) + 1;
    await chrome.storage.local.set({ [cle]: typeof brut === 'string' ? JSON.stringify(session) : session });
    return true;
  });
  ok(reecrite, 'la session est réécrite pendant la déconnexion (jeton rafraîchi)');
  await popup.waitForSelector('#login:not([hidden])');
  await popup.waitForTimeout(600);
  ok(
    (await popup.locator('#login').isVisible()) && (await popup.locator('#setup').isHidden()),
    'après la déconnexion : écran de connexion, pas l’accueil',
  );
  ok((await bandeau()) === '', `déconnexion pendant un affichage : aucun bandeau (${await bandeau()})`);
  ok((await repere()) !== true, `le repère « connecté » n’est pas resté posé (${await repere()})`);

  // 3. Popup rouvert : toujours rien
  await popup.reload();
  await popup.waitForSelector('#login:not([hidden])');
  await popup.waitForTimeout(300);
  ok((await bandeau()) === '', `popup rouvert : aucun bandeau (${await bandeau()})`);

  // 4. Déconnexion pendant que l'accueil finit de s'afficher (CI du 1er janvier : « Ouvrez la page à capturer. » sur
  //    l'écran de connexion, par intermittence). Les lectures de l'accueil sont retenues 1 s : la vérification de
  //    l'onglet, qui vient après elles, répondrait après la déconnexion
  await ctx.unrouteAll({ behavior: 'wait' });
  await connecter();
  await popup.waitForTimeout(1500);
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  await ctx.route('**/rest/v1/**', async (route) => {
    await new Promise((r) => setTimeout(r, 1000));
    await route.continue();
  });
  await connecter();
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  // Le temps que l'affichage de l'accueil, retenu, aille à son terme (vu rouge à 7 s avant la correction)
  await popup.waitForTimeout(7000);
  ok(
    (await bandeau()) === '' && (await popup.locator('#login').isVisible()),
    `déconnexion pendant que l’accueil s’affiche encore : aucun bandeau, l’écran de connexion reste (${await bandeau()})`,
  );

  await ctx.close();
})();
