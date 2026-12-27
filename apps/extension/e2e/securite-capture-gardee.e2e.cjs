/**
 * Revue de sécurité du 24/12 (docs/tech/extension-securite.md), deux constats corrigés.
 * S1, navigateur partagé : une capture gardée et pas encore envoyée restait proposée à la personne suivante
 *     qui se connectait à l'extension, avec ses images non masquées à l'écran de vérification.
 *  1. Autre compte connecté : pas de carte « capture non envoyée », et l'écran de vérification ouvert à la
 *     main ne montre aucune capture.
 *  2. Le premier compte reconnecté retrouve sa capture.
 * S2, messages réservés aux pages de l'extension : un script de l'extension injecté dans une page (le seul
 *     contexte qu'une page compromise pourrait atteindre) pouvait demander de supprimer la capture gardée ou
 *     de démarrer une capture.
 *  3. Depuis un script de contenu : « supprimer » et « démarrer » sont refusés, rien n'est effacé.
 *  4. Depuis le popup : toujours acceptés.
 * Le test sert lui-même son site (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build WXT_E2E=1).
 */
const { chromium } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
// Port libre choisi au lancement (un port fixe peut être déjà pris sur la machine de la CI)
let SITE = '';
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      '<body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1>' +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> <button id="b" style="font-size:18px;padding:10px">Filtrer</button></p>' +
      '</body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

const ext = path.resolve(__dirname, '../.output/chrome-mv3');
const ouvrir = async (profil) => {
  const ctx = await chromium.launchPersistentContext(profil, {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  return { ctx, extId, popup };
};
const gardees = (popup) =>
  popup.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-pending', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('captures', { keyPath: 'id' });
        r.onsuccess = () => {
          const g = r.result.transaction('captures').objectStore('captures').count();
          g.onsuccess = () => res(g.result);
        };
      }),
  );
/** Connexion si besoin, capture de `clics` étapes sur le site ; `terminer` ouvre la vérification. */
async function capturer(s, clics, terminer) {
  const { ctx, popup } = s;
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
  // Le popup choisit son écran après une lecture asynchrone de la session : on attend qu'il en montre un
  // (connexion ou accueil) avant de regarder lequel, sinon une lecture trop tôt saute la connexion
  await popup.waitForSelector('#login:not([hidden]), #setup:not([hidden])');
  if (await popup.locator('#login').isVisible()) {
    await popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await popup.fill('#email', 'a@b.c');
    await popup.fill('#password', 'x');
    await popup.click('button[form=login]');
  }
  await popup.waitForSelector('#setup:not([hidden])');
  // Le dernier onglet du site : celui qui vient d'être ouvert pour cette capture
  const tabId = await popup.evaluate(
    async (u) => (await chrome.tabs.query({ url: `${u}/*` })).pop().id,
    SITE,
  );
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Catalogue', tabId: a.tabId }),
    { WS, tabId },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  for (const id of clics) {
    const n = (await status()).steps;
    await page.locator(id).click({ delay: 120 });
    await until(async () => (await status()).steps > n, 8000);
    await page.waitForTimeout(600);
  }
  if (!terminer) return null;
  const reviewP = ctx.waitForEvent('page', (p) => p.url().includes('/review.html'));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.waitForSelector('#rail .rv-thumb');
  return review;
}
const carte = (popup) =>
  popup.evaluate(() => {
    const vu = (id) => {
      const e = document.getElementById(id);
      return !!e && e.getBoundingClientRect().height > 0;
    };
    return {
      carte: vu('unsent'),
      texte: document.getElementById('unsent').innerText.replace(/\s+/g, ' ').trim(),
      modes: vu('modes'),
      focus: document.activeElement?.id,
      nomme: document.getElementById('unsent').getAttribute('aria-labelledby'),
      icone: !!document.querySelector('#unsent .ux-ico svg.lucide-cloud-off'),
    };
  });

(async () => {
  await new Promise((r) => site.listen(0, r));
  SITE = `http://localhost:${site.address().port}`;
  const s = await ouvrir(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')));
  const { ctx, extId, popup } = s;
  // Compte A : capture de deux étapes, vérification ouverte puis fermée sans envoyer
  const review = await capturer(s, ['#a', '#b'], true);
  await review.close();
  ok((await gardees(popup)) === 2, 'compte A : deux captures gardées, pas encore envoyées');

  // 3. Messages réservés aux pages de l'extension, envoyés depuis un script de contenu (monde isolé d'une page)
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  const depuisPage = (message) =>
    popup.evaluate(
      async (a) => {
        const [r] = await chrome.scripting.executeScript({
          target: { tabId: a.tabId },
          world: 'ISOLATED',
          func: (m) =>
            chrome.runtime.sendMessage(m).then(
              (x) => (x === undefined ? null : x),
              () => 'erreur',
            ),
          args: [a.message],
        });
        return r?.result ?? null;
      },
      { tabId, message },
    );
  const suppr = await depuisPage({ type: 'fd:unsent-discard' });
  ok(
    (await gardees(popup)) === 2 && suppr !== true,
    `script de contenu : « supprimer la capture gardée » est refusé, rien n’est effacé (${await gardees(popup)} captures, réponse ${JSON.stringify(suppr)})`,
  );
  const lu = await depuisPage({ type: 'fd:unsent' });
  ok(lu === null, `script de contenu : il ne lit pas la capture gardée (${JSON.stringify(lu)})`);
  await popup
    .evaluate(() => chrome.runtime.sendMessage({ type: 'fd:unsent-discard' }).then(() => null))
    .catch(() => null);
  ok((await gardees(popup)) === 0, 'popup : « supprimer » est accepté (4)');
  const lance = await depuisPage({ type: 'fd:start', workspaceId: WS, title: 'Forcée', tabId });
  const etat = await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  ok(
    !etat.recording && lance === null,
    `script de contenu : « démarrer une capture » est refusé (en cours : ${etat.recording})`,
  );

  // Nouvelle capture du compte A, gardée
  const review2 = await capturer(s, ['#a', '#b'], true);
  await review2.close();
  ok((await gardees(popup)) === 2, 'compte A : deux captures de nouveau gardées');

  // 1. Compte B sur le même navigateur
  await popup.reload();
  await popup.waitForSelector('#setup:not([hidden])');
  // La carte bloque l'accueil : la déconnexion passe par le menu
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  const B = '99999999-9999-4999-8999-999999999999';
  const compte = (u) => fetch('http://localhost:54400/__user', { method: 'POST', body: JSON.stringify(u) });
  await compte({ id: B, email: 'b@acme.example' });
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'b@acme.example');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  // L'accueil se rend en plusieurs temps (espaces, carte, modes) : on attend la carte de ce compte et son focus,
  // au plus 5 s, au lieu d'un délai fixe. Le contrôle plus bas reste le même : le focus doit y être.
  await popup
    .waitForFunction(
      () =>
        document.getElementById('unsent-t')?.textContent === 'Capture d’un autre compte' &&
        document.activeElement?.id === 'unsent-switch',
      null,
      { timeout: 5000 },
    )
    .catch(() => undefined);
  const cB = await carte(popup);
  ok(
    cB.carte &&
      !cB.modes &&
      /^Capture d’un autre compte Elle n’appartient pas à ce compte\. Supprimez-la pour en démarrer une nouvelle\. Changer de compte Supprimer$/.test(
        cB.texte,
      ) &&
      !/Catalogue|étape|espace/.test(cB.texte),
    `compte B : la carte dit seulement qu’une capture d’un autre compte attend, sans rien en montrer (${cB.texte})`,
  );
  const refus = await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'B', tabId: a.tabId }).then(
        (r) => JSON.stringify(r ?? null),
        (e) => String(e.message ?? e),
      ),
    {
      WS,
      tabId: await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` })).pop().id, SITE),
    },
  );
  const enCours = (await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }))).recording;
  ok(
    !enCours && (await gardees(popup)) === 2,
    `compte B : démarrer une capture est refusé tant qu’il n’a pas supprimé, rien n’est effacé en silence (en cours : ${enCours})`,
  );
  const dit = `${refus} ${JSON.stringify(await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' })))}`;
  ok(
    dit.includes(
      'Une capture d’un autre compte attend sur ce navigateur. Ouvrez l’extension pour changer de compte ou la supprimer avant d’en démarrer une.',
    ),
    `compte B : le refus dit les deux issues, changer de compte ou supprimer (${refus.slice(0, 160)})`,
  );
  const rB = await ctx.newPage();
  await rB.goto(`chrome-extension://${extId}/review.html`);
  await rB.waitForSelector('#state.is-done', { timeout: 15000 }).catch(() => undefined);
  await rB.waitForTimeout(500);
  const vuB = await rB.evaluate(() => ({
    vignettes: document.querySelectorAll('#rail .rv-thumb').length,
    images: document.querySelectorAll('img[src^="blob:"]').length,
    envoi: document.getElementById('send').disabled,
  }));
  ok(
    vuB.vignettes === 0 && vuB.images === 0 && vuB.envoi,
    `compte B : l’écran de vérification ouvert à la main ne montre aucune capture du compte A (${JSON.stringify(vuB)})`,
  );
  await rB.close();
  ok((await gardees(popup)) === 2, 'les captures du compte A ne sont pas effacées pour autant');

  // 2. Le compte A se reconnecte, par l'issue neutre de la carte (0.4.6, C3) : « Changer de compte » déconnecte et
  // rouvre la connexion, sans rien effacer ni rien montrer de l'autre compte
  const issue = await popup.evaluate(() => {
    const b = document.getElementById('unsent-switch');
    const boutons = [...document.querySelectorAll('#unsent-main .ux-row button')].filter((x) => !x.hidden);
    return {
      neutre: !!b && !/btn-primary|btn-danger|ux-del/.test(b.className),
      ordre: boutons.map((x) => x.id).join(','),
      // Focus lu à l'ouverture de la carte (plus haut) : entre-temps, un autre écran a été ouvert
      focus: null,
    };
  });
  issue.focus = cB.focus;
  // Pour le diagnostic si le focus n'y est pas : où il est maintenant
  issue.maintenant = await popup.evaluate(
    () =>
      `${document.activeElement?.tagName}#${document.activeElement?.id}.${document.activeElement?.className}`,
  );
  ok(
    issue.neutre && issue.ordre === 'unsent-switch,unsent-delete' && issue.focus === 'unsent-switch',
    `compte B : « Changer de compte », neutre, avant « Supprimer », avec le focus à l’ouverture (${JSON.stringify(issue)})`,
  );
  await popup.click('#unsent-switch');
  await popup.waitForSelector('#login:not([hidden])', { timeout: 10000 }).catch(() => undefined);
  const change = await popup.evaluate(async () => ({
    connexion: !document.getElementById('login').hidden,
    session: Object.keys(await chrome.storage.local.get(null)).filter((k) => /^sb-/.test(k)).length,
    texte: document.body.innerText,
    // La carte du compte qui vient de partir ne doit pas rester en place pour le suivant
    carte: !document.getElementById('unsent').hidden,
  }));
  ok(
    change.carte === false,
    `hors session : la carte du compte précédent est retirée, le suivant ne la verra pas un instant (carte encore là : ${change.carte})`,
  );
  ok(
    change.connexion && change.session === 0 && !/a@b\.c/.test(change.texte),
    `« Changer de compte » : déconnecté, écran de connexion, l’autre compte n’est pas nommé (${JSON.stringify({ connexion: change.connexion, session: change.session })})`,
  );
  ok((await gardees(popup)) === 2, '« Changer de compte » n’efface pas la capture gardée');
  await compte({ id: '00000000-0000-0000-0000-0000000000aa', email: 'a@b.c' });
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'a@b.c');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#setup:not([hidden])');
  await popup.waitForSelector('#unsent:not([hidden])', { timeout: 10000 }).catch(() => undefined);
  const cA = await carte(popup);
  ok(
    cA.carte && /2 étapes · Catalogue/.test(cA.texte),
    `compte A reconnecté : il retrouve sa capture (${cA.texte.slice(0, 60)}…)`,
  );

  // 2 bis. Le compte B revient et choisit de supprimer : confirmation, puis les modes reviennent
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  await compte({ id: B, email: 'b@acme.example' });
  await popup
    .locator('#login-other:visible')
    .click({ timeout: 3000 })
    .catch(() => undefined);
  await popup.fill('#email', 'b@acme.example');
  await popup.fill('#password', 'x');
  await popup.click('button[form=login]');
  await popup.waitForSelector('#unsent:not([hidden])');
  await popup.click('#unsent-delete');
  const demande = (await popup.locator('#unsent-ask').innerText()).replace(/\s+/g, ' ').trim();
  ok(
    /^Supprimer cette capture \? Elle n’a pas été envoyée : elle sera perdue pour l’autre compte\. Supprimer la capture Annuler$/.test(
      demande,
    ) && (await gardees(popup)) === 2,
    `compte B : « Supprimer » demande une confirmation, rien n’est encore effacé (${demande})`,
  );
  await popup.click('#unsent-yes');
  await popup.waitForSelector('#unsent', { state: 'hidden' });
  const apres = await carte(popup);
  ok(
    (await gardees(popup)) === 0 && !apres.carte && apres.modes,
    'compte B : après confirmation, la capture est supprimée et les modes reviennent',
  );
  await compte({ id: '00000000-0000-0000-0000-0000000000aa', email: 'a@b.c' });

  // 3. Après « Se déconnecter » : rien de lié au compte ne reste, ni session ni repères de travail
  await popup.evaluate(() =>
    chrome.storage.local.set({
      'fd.addTarget': { demoId: 'x', title: 'Démo de A' },
      'fd.attach': { demoId: 'x' },
      'fd.linkedSeries': ['x'],
      'fd.lastWorkspace': 'x',
    }),
  );
  await popup.click('#more');
  await popup.click('#logout');
  await popup.waitForSelector('#login:not([hidden])');
  const reste = await popup.evaluate(async () => ({
    local: Object.keys(await chrome.storage.local.get(null)).sort(),
    session: Object.keys(await chrome.storage.session.get(null)).sort(),
  }));
  const interdit = /^sb-|^fd\.(addTarget|attach|linkedSeries|lastWorkspace|signedIn|connect|sendState)$/;
  ok(
    !reste.local.some((k) => interdit.test(k)) && !reste.session.some((k) => interdit.test(k)),
    `après la déconnexion : ni session ni repère du compte (reste ${JSON.stringify(reste)})`,
  );
  await ctx.close();
  site.close();
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  // Le faux serveur est partagé : il retrouve toujours le compte de départ
  .finally(() =>
    fetch('http://localhost:54400/__user', {
      method: 'POST',
      body: JSON.stringify({ id: '00000000-0000-0000-0000-0000000000aa', email: 'a@b.c' }),
    })
      .catch(() => undefined)
      .then(() => process.exit(process.exitCode ?? 0)),
  );
