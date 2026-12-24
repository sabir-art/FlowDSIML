/**
 * « Se connecter avec TutoClick » (docs/tech/extension-connexion-app.md), côté extension, contre le faux
 * Supabase. La page de l'app est jouée par le test : une page de l'origine de l'app envoie le message.
 *  1. Le bouton du popup ouvre la page de l'app avec un nonce de 256 bits ; aucun jeton dans l'adresse.
 *  2. Refus : mauvaise origine (le canal n'existe pas), mauvais nonce, champ en trop, code mal formé.
 *  3. Message valide : l'extension échange le code contre SA session (verify), le popup est connecté.
 *  4. Refus du même message rejoué, et de tout message sans demande en attente.
 *  5. Refus d'une demande de plus de 5 minutes ; elle est retirée.
 *  6. La déconnexion de l'extension ne ferme que sa session (scope=local).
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
const APP = 'http://localhost:54400';
const CODE = 'code-fictif-0123456789abcdef0123456789';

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
  const journal = async () => (await fetch(`${APP}/__log`)).json();
  const debut = (await journal()).length;
  const depuis = async () => (await journal()).slice(debut);
  const send = (page, m) =>
    page.evaluate(
      ([id, m]) =>
        new Promise((resolve) => {
          if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return resolve('no-channel');
          chrome.runtime.sendMessage(id, m, (r) => resolve(chrome.runtime.lastError ? 'no-response' : r));
        }),
      [extId, m],
    );
  const app = await ctx.newPage();
  await app.goto(`${APP}/page`);
  const ailleurs = await ctx.newPage();
  await ailleurs.goto('http://127.0.0.1:54400/page');
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.waitForSelector('#login:not([hidden])');
  const attente = () =>
    popup.evaluate(async () => (await chrome.storage.session.get('fd.connect'))['fd.connect']);

  // Sans demande ouverte par le popup : tout est refusé
  const sans = await send(app, { type: 'fd:connect', v: 1, nonce: 'a'.repeat(64), tokenHash: CODE });
  ok(
    sans?.ok === false && sans.error === 'no-request',
    `sans demande en attente : refus (${JSON.stringify(sans)})`,
  );

  // 1. Le bouton ouvre la page de l'app
  const bouton = popup.locator('#connect-app');
  ok(
    (await bouton.isVisible()) && (await bouton.innerText()).trim() === 'Se connecter avec TutoClick',
    'popup : bouton « Se connecter avec TutoClick »',
  );
  const ouvert = ctx.waitForEvent('page');
  await bouton.click();
  const onglet = await ouvert;
  const adresse = onglet.url();
  const nonce = /^http:\/\/localhost:54400\/#\/extension\/connexion\?n=([0-9a-f]{64})$/.exec(adresse)?.[1];
  ok(!!nonce, `la page de l’app s’ouvre avec un nonce de 256 bits (${adresse.replace(/n=.*/, 'n=…')})`);
  ok(!/token|code|access|refresh/i.test(adresse), 'aucun jeton dans l’adresse');
  const p = await attente();
  ok(
    p?.nonce === nonce && Date.now() - p.at < 10000,
    'la demande est gardée dans le stockage de session de l’extension',
  );

  // 2. Refus
  const etranger = await send(ailleurs, { type: 'fd:connect', v: 1, nonce, tokenHash: CODE });
  ok(
    etranger === 'no-channel',
    `mauvaise origine, même avec le bon nonce : le canal n’existe pas (${JSON.stringify(etranger)})`,
  );
  const faux = await send(app, { type: 'fd:connect', v: 1, nonce: 'b'.repeat(64), tokenHash: CODE });
  ok(faux?.ok === false && faux.error === 'nonce', `mauvais nonce : refus (${JSON.stringify(faux)})`);
  const entrop = await send(app, {
    type: 'fd:connect',
    v: 1,
    nonce,
    tokenHash: CODE,
    email: 'autre@acme.example',
  });
  ok(
    entrop?.ok === false && entrop.error === 'schema',
    `champ en trop (un e-mail) : refus (${JSON.stringify(entrop)})`,
  );
  const malforme = await send(app, { type: 'fd:connect', v: 1, nonce, tokenHash: 'https://x.example/?t=1' });
  ok(
    malforme?.ok === false && malforme.error === 'token',
    `code mal formé : refus (${JSON.stringify(malforme)})`,
  );
  ok(
    !(await depuis()).some((l) => l.u.startsWith('/auth/v1/verify')),
    'aucun refus n’a déclenché d’échange avec le serveur',
  );
  ok((await attente())?.nonce === nonce, 'la demande est toujours en attente après ces refus');

  // 3. Message valide
  const bon = { type: 'fd:connect', v: 1, nonce, tokenHash: CODE };
  const accepte = await send(app, bon);
  ok(accepte?.ok === true, `message valide : accepté (${JSON.stringify(accepte)})`);
  const echanges = (await depuis()).filter((l) => l.u.startsWith('/auth/v1/verify'));
  const corps = JSON.parse(echanges[0]?.body ?? '{}');
  ok(
    echanges.length === 1 && corps.token_hash === CODE && corps.type === 'magiclink',
    `l’extension échange le code contre sa propre session (${echanges.length} échange, type ${corps.type})`,
  );
  ok((await attente()) === undefined, 'la demande est effacée : usage unique');
  await popup.reload();
  await popup.waitForSelector('#setup:not([hidden])', { timeout: 15000 });
  ok(true, 'le popup rouvert est connecté');

  // 4. Rejeu
  const rejoue = await send(app, bon);
  ok(
    rejoue?.ok === false && rejoue.error === 'no-request',
    `même message rejoué : refus (${JSON.stringify(rejoue)})`,
  );
  ok(
    (await depuis()).filter((l) => l.u.startsWith('/auth/v1/verify')).length === 1,
    'le rejeu ne déclenche aucun échange',
  );

  // 5. Demande expirée
  const vieux = 'c'.repeat(64);
  await popup.evaluate(
    (n) => chrome.storage.session.set({ 'fd.connect': { nonce: n, at: Date.now() - 5 * 60000 - 1000 } }),
    vieux,
  );
  const expire = await send(app, { type: 'fd:connect', v: 1, nonce: vieux, tokenHash: CODE });
  ok(
    expire?.ok === false && expire.error === 'expired',
    `demande de plus de 5 minutes : refus (${JSON.stringify(expire)})`,
  );
  ok((await attente()) === undefined, 'la demande expirée est retirée');

  // 6. Déconnexion de l'extension : sa session seulement
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  const sorties = (await depuis()).filter((l) => l.u.startsWith('/auth/v1/logout'));
  ok(
    sorties.length === 1 && /scope=local/.test(sorties[0].u),
    `la déconnexion ne ferme que la session de l’extension (${sorties.map((l) => l.u).join(', ')})`,
  );
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
