/**
 * « Se connecter avec TutoClick » (docs/tech/extension-connexion-app.md, spec docs/ux/specs/
 * extension-connexion-app.md), côté extension, contre le faux Supabase. La page de l'app est jouée par le
 * test : une page de l'origine de l'app envoie les messages convenus avec le dev principal.
 *  1. Le bouton, en tête du formulaire, ouvre la page de l'app avec un nonce de 128 bits et l'identifiant de
 *     l'extension ; aucun jeton dans l'adresse. Le popup passe en attente (« Autorisez la connexion »).
 *  2. « Annuler » retire la demande et rend le formulaire.
 *  3. `fd:connect-check` : oui si la demande est valable, sans la consommer.
 *  4. Refus : mauvaise origine (le canal n'existe pas), mauvais nonce, champ en trop, code mal formé.
 *  5. Message valide : l'extension échange le code contre SA session ; le popup en attente passe seul au
 *     choix du mode.
 *  6. Refus du même message rejoué, et de tout message sans demande en attente.
 *  7. Demande de plus de 5 minutes : refusée et retirée ; le popup dit « La demande a expiré. Recommencez. »
 *  8. Déconnexion : globale (décision du chef), et « Votre session TutoClick a été fermée. » quand la session a été
 *     fermée ailleurs.
 * Usage : voir capture.e2e.cjs (build WXT_E2E=1, WXT_APP_URL sur le faux serveur).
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

  const C = (extra) => ({ type: 'fd:connect', v: 1, ...extra });
  const K = (nonce) => ({ type: 'fd:connect-check', v: 1, nonce });
  const bandeau = async () => (await popup.locator('#error-text').innerText()).trim();

  // Sans demande ouverte par le popup : tout est refusé
  const sans = await send(app, C({ nonce: 'a'.repeat(32), code: CODE }));
  ok(
    sans?.ok === false && sans.error === 'no-request',
    `sans demande en attente : refus (${JSON.stringify(sans)})`,
  );
  const sansK = await send(app, K('a'.repeat(32)));
  ok(
    sansK?.ok === false && sansK.error === 'no-request',
    `contrôle sans demande : refus (${JSON.stringify(sansK)})`,
  );

  // 1. Le bouton ouvre la page de l'app, le popup attend
  const bouton = popup.locator('#connect-app');
  // 0.4.25 (spec extension-0425-nouvel-utilisateur, P2-3) : le bouton de l'app est le seul bouton principal ; le
  // formulaire est replié derrière « Utiliser une autre adresse e‑mail »
  const replie = await popup.evaluate(() => {
    const b = document.getElementById('connect-app');
    const haut = (id) => document.getElementById(id).getBoundingClientRect().height;
    return {
      texte: b.textContent.trim(),
      principal: b.classList.contains('btn-primary'),
      large:
        Math.round(b.getBoundingClientRect().width) ===
        Math.round(b.parentElement.getBoundingClientRect().width),
      lien: document.getElementById('login-other').textContent.trim(),
      lienVu: haut('login-other') > 0,
      champs: haut('email') + haut('password'),
      sep: haut('connect-sep'),
      envoyer: haut('foot-login'),
    };
  });
  ok(
    replie.texte === 'Se connecter avec TutoClick' &&
      replie.principal &&
      replie.large &&
      replie.lien === 'Utiliser une autre adresse e\u2011mail' &&
      replie.lienVu &&
      replie.champs === 0 &&
      replie.sep === 0 &&
      replie.envoyer === 0,
    `popup : bouton principal seul, pleine largeur ; formulaire replié derrière « Utiliser une autre adresse e‑mail » (${JSON.stringify(replie)})`,
  );
  await popup.click('#login-other');
  const ecran = await popup.evaluate(() => {
    const b = document.getElementById('connect-app');
    const sep = document.getElementById('connect-sep');
    const mail = document.getElementById('email');
    return {
      ordre:
        b.getBoundingClientRect().bottom <= sep.getBoundingClientRect().top &&
        sep.getBoundingClientRect().bottom <= mail.getBoundingClientRect().top,
      sep: sep.textContent.trim(),
      lien: document.getElementById('login-other').getBoundingClientRect().height,
      focus: document.activeElement?.id,
      envoyer: document.getElementById('foot-login').getBoundingClientRect().height > 0,
      google: document.getElementById('google-hint').getBoundingClientRect().height,
      oubli: document.getElementById('forgot-link').getBoundingClientRect().height > 0,
    };
  });
  ok(
    ecran.ordre &&
      ecran.sep === 'ou avec votre e\u2011mail' &&
      ecran.lien === 0 &&
      ecran.focus === 'email' &&
      ecran.envoyer,
    `formulaire déplié : bouton de l’app, « ou avec votre e-mail », les champs, focus sur l’e-mail (${JSON.stringify(ecran)})`,
  );
  ok(
    ecran.google === 0 && ecran.oubli,
    'la ligne « Inscrit avec Google ? » est retirée, « Mot de passe oublié ? » reste',
  );
  // Erreurs sous le champ, reliées à lui
  const erreur = async (champ) =>
    popup.evaluate((id) => {
      const i = document.getElementById(id);
      const e = document.getElementById(`${id}-err`);
      return {
        texte: e.hidden ? '' : e.textContent.trim(),
        invalide: i.getAttribute('aria-invalid'),
        decrit: i.getAttribute('aria-describedby'),
        focus: document.activeElement?.id,
        bandeau: !document.getElementById('error').hidden,
      };
    }, champ);
  await popup.click('button[form=login]');
  const e1 = await erreur('email');
  await popup.fill('#email', 'camille@');
  const efface = await erreur('email');
  await popup.click('button[form=login]');
  const e2 = await erreur('email');
  await popup.fill('#email', 'camille@acme.example');
  await popup.click('button[form=login]');
  const e3 = await erreur('password');
  const conforme = (e, texte, id) =>
    e.texte === texte && e.invalide === 'true' && e.decrit === `${id}-err` && e.focus === id && !e.bandeau;
  ok(
    conforme(e1, 'Saisissez votre adresse e\u2011mail.', 'email') &&
      efface.texte === '' &&
      efface.invalide === null &&
      conforme(e2, 'Cette adresse e\u2011mail est incomplète.', 'email') &&
      conforme(e3, 'Saisissez votre mot de passe.', 'password'),
    `erreurs sous le champ (vide, incomplète, mot de passe vide), aria-invalid et aria-describedby, effacées à la saisie (${JSON.stringify([e1, e2, e3])})`,
  );
  await popup.fill('#email', '');
  // EXT-044-01 : un seul bouton principal plein dans la vue de connexion. Avec « Se connecter avec TutoClick »,
  // le « Se connecter » du formulaire passe en secondaire (contour) : même libellé, même place, Entrée l'envoie
  const boutons = await popup.evaluate(() => {
    const vus = [...document.querySelectorAll('button, a.btn')].filter(
      (b) => b.getBoundingClientRect().height > 0 && b.classList.contains('btn-primary'),
    );
    const f = document.querySelector('button[form="login"]');
    const cs = getComputedStyle(f);
    return {
      principaux: vus.map((b) => b.id || b.textContent.trim()),
      formulaire: f.textContent.trim(),
      classe: f.className,
      type: f.type,
      fondCommeTutoClick:
        cs.backgroundColor === getComputedStyle(document.getElementById('connect-app')).backgroundColor,
      contour: cs.borderTopStyle !== 'none' && parseFloat(cs.borderTopWidth) > 0,
    };
  });
  ok(
    boutons.principaux.length === 1 &&
      boutons.principaux[0] === 'connect-app' &&
      boutons.formulaire === 'Se connecter' &&
      boutons.type === 'submit' &&
      !boutons.fondCommeTutoClick &&
      boutons.contour,
    `un seul bouton principal plein ; « Se connecter » du formulaire en secondaire, avec un contour (${JSON.stringify(boutons)})`,
  );
  const ouvrir = async () => {
    const ouvert = ctx.waitForEvent('page');
    await bouton.click();
    const onglet = await ouvert;
    await popup.bringToFront();
    return onglet.url();
  };
  let adresse = await ouvrir();
  const lu = (a) =>
    new RegExp(`^http://localhost:54400/#/extension/connexion\\?n=([0-9a-f]{32})&ext=${extId}$`).exec(a)?.[1];
  ok(
    !!lu(adresse),
    `la page de l’app s’ouvre avec un nonce de 128 bits et l’identifiant de l’extension (${adresse.replace(/n=[0-9a-f]+/, 'n=…')})`,
  );
  ok(!/token|code|access|refresh/i.test(adresse), 'aucun jeton dans l’adresse');
  await popup.waitForSelector('#connect-wait:not([hidden])');
  const att = await popup.evaluate(() => ({
    texte: document.getElementById('connect-wait').innerText.replace(/\s+/g, ' ').trim(),
    live: document.getElementById('connect-wait').getAttribute('aria-live'),
    formulaire: document.getElementById('login').hidden && document.getElementById('foot-login').hidden,
  }));
  ok(
    att.texte === 'Autorisez la connexion dans l’onglet TutoClick qui vient de s’ouvrir. Annuler' &&
      att.live === 'polite' &&
      att.formulaire,
    `popup en attente : roue, « Autorisez la connexion », « Annuler », formulaire masqué (${JSON.stringify(att)})`,
  );
  if (process.env.SHOTS_DIR)
    await popup.screenshot({ path: `${process.env.SHOTS_DIR}/connexion-attente.png` });

  // 2. « Annuler »
  const annule = lu(adresse);
  await popup.click('#connect-cancel');
  await popup.waitForSelector('#login:not([hidden])');
  ok((await attente()) === undefined, '« Annuler » retire la demande et rend le formulaire');
  const apresAnnul = await send(app, K(annule));
  ok(apresAnnul?.error === 'no-request', `le nonce annulé ne vaut plus rien (${JSON.stringify(apresAnnul)})`);
  if (process.env.SHOTS_DIR)
    await popup.screenshot({ path: `${process.env.SHOTS_DIR}/connexion-formulaire.png` });

  // Nouvelle demande
  adresse = await ouvrir();
  const nonce = lu(adresse);
  await popup.waitForSelector('#connect-wait:not([hidden])');
  const p = await attente();
  ok(
    p?.nonce === nonce && Date.now() - p.at < 10000,
    'la demande est gardée dans le stockage de session de l’extension',
  );

  // 3. Contrôle sans effet
  const controle = await send(app, K(nonce));
  ok(
    controle?.ok === true && (await attente())?.nonce === nonce,
    `contrôle : demande valable, non consommée (${JSON.stringify(controle)})`,
  );
  const controleFaux = await send(app, K('b'.repeat(32)));
  ok(
    controleFaux?.error === 'nonce',
    `contrôle avec un mauvais nonce : refus (${JSON.stringify(controleFaux)})`,
  );

  // 4. Refus
  const etranger = await send(ailleurs, C({ nonce, code: CODE }));
  ok(
    etranger === 'no-channel',
    `mauvaise origine, même avec le bon nonce : le canal n’existe pas (${JSON.stringify(etranger)})`,
  );
  const faux = await send(app, C({ nonce: 'b'.repeat(32), code: CODE }));
  ok(faux?.ok === false && faux.error === 'nonce', `mauvais nonce : refus (${JSON.stringify(faux)})`);
  const entrop = await send(app, C({ nonce, code: CODE, email: 'autre@acme.example' }));
  ok(
    entrop?.ok === false && entrop.error === 'schema',
    `champ en trop (un e-mail) : refus (${JSON.stringify(entrop)})`,
  );
  const malforme = await send(app, C({ nonce, code: 'https://x.example/?t=1' }));
  ok(
    malforme?.ok === false && malforme.error === 'code',
    `code mal formé : refus (${JSON.stringify(malforme)})`,
  );
  ok(
    !(await depuis()).some((l) => l.u.startsWith('/auth/v1/verify')),
    'aucun refus n’a déclenché d’échange avec le serveur',
  );
  ok((await attente())?.nonce === nonce, 'la demande est toujours en attente après ces refus');

  // 5. Message valide : le popup en attente passe seul au choix du mode
  const bon = C({ nonce, code: CODE });
  const accepte = await send(app, bon);
  ok(accepte?.ok === true, `message valide : accepté (${JSON.stringify(accepte)})`);
  const echanges = (await depuis()).filter((l) => l.u.startsWith('/auth/v1/verify'));
  const corps = JSON.parse(echanges[0]?.body ?? '{}');
  ok(
    echanges.length === 1 && corps.token_hash === CODE && corps.type === 'magiclink',
    `l’extension échange le code contre sa propre session (${echanges.length} échange, type ${corps.type})`,
  );
  ok((await attente()) === undefined, 'la demande est effacée : usage unique');
  const passe = await popup
    .waitForSelector('#setup:not([hidden])', { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  ok(
    passe && (await popup.locator('#connect-wait').isHidden()),
    'le popup en attente passe seul au choix du mode',
  );

  // 6. Rejeu
  const rejoue = await send(app, bon);
  ok(
    rejoue?.ok === false && rejoue.error === 'no-request',
    `même message rejoué : refus (${JSON.stringify(rejoue)})`,
  );
  ok(
    (await depuis()).filter((l) => l.u.startsWith('/auth/v1/verify')).length === 1,
    'le rejeu ne déclenche aucun échange',
  );

  // 8a. Déconnexion depuis l'extension : globale, sans message « déconnecté ailleurs »
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  const sorties = (await depuis()).filter((l) => l.u.startsWith('/auth/v1/logout'));
  ok(
    sorties.length === 1 && !/scope=local/.test(sorties[0].u),
    `« Se déconnecter » ferme toutes les sessions de la personne, app comprise (${sorties.map((l) => l.u).join(', ')})`,
  );
  // Échec isolé en CI le 26/12 (non reproduit) : le texte du bandeau est dit, pour savoir lequel s'affiche
  const sansBandeau = await popup.locator('#error').isHidden();
  const vu = sansBandeau ? '' : ` (« ${((await popup.locator('#error-text').textContent()) ?? '').trim()} »)`;
  ok(sansBandeau, `déconnexion voulue : aucun bandeau${vu}`);

  // 7. Demande expirée
  const vieux = 'c'.repeat(32);
  await popup.evaluate(
    (n) => chrome.storage.session.set({ 'fd.connect': { nonce: n, at: Date.now() - 5 * 60000 - 1000 } }),
    vieux,
  );
  const expire = await send(app, C({ nonce: vieux, code: CODE }));
  ok(
    expire?.ok === false && expire.error === 'expired',
    `demande de plus de 5 minutes : refus (${JSON.stringify(expire)})`,
  );
  ok((await attente()) === undefined, 'la demande expirée est retirée');
  await popup.evaluate(
    (n) => chrome.storage.session.set({ 'fd.connect': { nonce: n, at: Date.now() - 5 * 60000 - 1000 } }),
    vieux,
  );
  await popup.reload();
  await popup.waitForSelector('#error:not([hidden])');
  const ton = () =>
    popup.evaluate(() => {
      const e = document.getElementById('error');
      const vue = [...e.querySelectorAll(':scope > svg')].filter(
        (x) => getComputedStyle(x).display !== 'none',
      );
      return {
        classes: [...e.classList].filter((c) => c.startsWith('err--')).join(' '),
        role: e.getAttribute('role'),
        icone: vue.map((x) => [...x.classList].find((c) => c.startsWith('lucide-'))).join(' '),
        focus: document.activeElement?.id,
      };
    });
  const tonExpire = await ton();
  ok(
    tonExpire.classes === 'err--warn' &&
      tonExpire.role === 'status' &&
      /triangle-alert/.test(tonExpire.icone) &&
      tonExpire.focus === 'connect-app',
    `demande expirée : bandeau Attention (ambre, triangle), role=status, focus sur le bouton (${JSON.stringify(tonExpire)})`,
  );
  ok(
    (await bandeau()) === 'La demande a expiré. Recommencez.' && (await popup.locator('#login').isVisible()),
    `popup rouvert après 5 minutes : formulaire et « La demande a expiré. Recommencez. » (${await bandeau()})`,
  );

  // 8b. Session fermée ailleurs (déconnexion dans l'app) : le popup le dit
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'camille@acme.example');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.route('**/auth/v1/user**', (r) =>
    r.fulfill({
      status: 403,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 403,
        error_code: 'session_not_found',
        msg: 'Session from session_id claim in JWT does not exist',
      }),
    }),
  );
  await popup.reload();
  await popup.waitForSelector('#login:not([hidden])');
  await popup.waitForSelector('#error:not([hidden])');
  ok(
    (await bandeau()) === 'Votre session TutoClick a été fermée. Reconnectez-vous pour continuer.',
    `session fermée ailleurs : le popup le dit (${await bandeau()})`,
  );
  const tonFerme = await ton();
  ok(
    tonFerme.classes === 'err--info' &&
      tonFerme.role === 'status' &&
      /info/.test(tonFerme.icone) &&
      tonFerme.focus === 'connect-app',
    `session fermée : bandeau Information (neutre, icône info), role=status, focus sur la première commande (${JSON.stringify(tonFerme)})`,
  );
  await popup.reload();
  await popup.waitForSelector('#login:not([hidden])');
  await popup.waitForTimeout(400);
  ok(await popup.locator('#error').isHidden(), 'le message n’est dit qu’une fois');
  // Réseau coupé au contrôle de la session : personne n'est déconnecté
  await popup.unroute('**/auth/v1/user**');
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'camille@acme.example');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.route('**/auth/v1/user**', (r) => r.abort('internetdisconnected'));
  await popup.reload();
  const reste = await popup
    .waitForSelector('#setup:not([hidden])', { timeout: 15000 })
    .then(() => true)
    .catch(() => false);
  ok(reste, 'réseau coupé pendant ce contrôle : la personne reste connectée');
  await ctx.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
