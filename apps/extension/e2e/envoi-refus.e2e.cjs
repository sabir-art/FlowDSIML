/**
 * Passage « tout va mal » : le serveur REFUSE l'envoi pour une raison que « Réessayez » ne règle pas. Les deux
 * écrans de vérification disaient « L'envoi a échoué. Réessayez. » (ou, pour la session, « Reconnectez-vous »
 * sans dire où). Les réponses du serveur sont remplacées par le test (aucune donnée réelle).
 * Pour chaque refus, en captures d'écran et en copie HTML :
 *  1. le message dit ce qui s'est passé, en français, et que les captures restent dans le navigateur ;
 *  2. il ne dit pas « Réessayez » quand réessayer ne sert à rien ;
 *  3. les captures sont toujours là et le bouton d'envoi redevient disponible ;
 *  4. la cause levée, le même bouton envoie (aucune étape à refaire).
 * Refus joués : session expirée (avec « Se reconnecter », puis « Vous êtes reconnecté. » et « Reprendre
 * l'envoi ») ; droits retirés ou espace supprimé (l'espace est nommé) ; limite d'étapes de l'offre ; envoi trop
 * lourd (en captures d'écran, l'étape est nommée, « Aller à l'étape 1 » y mène, et la retirer lève le refus).
 * Et la panne du serveur (500), où réessayer peut marcher : le message et le bouton disent « Réessayer ».
 * Textes : docs/ux/specs/extension-echecs.md. Le test sert lui-même son site (port libre choisi au lancement). Usage : voir capture.e2e.cjs (build
 * WXT_E2E=1, WXT_APP_URL=http://localhost:54400).
 */
const { chromium } = require('playwright');
require('./build-app-url.cjs')();
const path = require('path');
const os = require('os');
const fs = require('fs');

const ok = (c, l) => {
  console.log(`${c ? 'ok' : 'NOT OK'} - ${l}`);
  if (!c) process.exitCode = 1;
};
const WS = '11111111-1111-1111-1111-111111111111';
let SITE = '';
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      `<body style="font-family:sans-serif;padding:24px"><h1>Catalogue ${req.url}</h1>` +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button> ' +
      '<button id="b" style="font-size:18px;padding:10px">Filtrer</button> <a id="l" href="/fiche">Fiche</a></p>' +
      '</body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};
const { REFUS } = require('./refus-envoi.cjs');

async function jouer(mode, refus) {
  const nom = `${mode === 'html' ? 'copie HTML' : 'captures d’écran'}, ${refus.nom}`;
  const ext = path.resolve(__dirname, '../.output/chrome-mv3');
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')), {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const page = await ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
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
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Catalogue',
        tabId: a.tabId,
        ...(a.mode === 'html' ? { mode: 'html' } : {}),
      }),
    { WS, tabId, mode },
  );
  const status = () => popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  await page.bringToFront();
  await page.waitForSelector('[data-fd-ui]', { state: 'attached' });
  await page.waitForTimeout(800);
  if (mode === 'html') {
    await page.locator('#l').click();
    await until(async () => (await status()).steps >= 2, 10000);
  } else {
    for (const id of ['#a', '#b']) {
      const n = (await status()).steps;
      await page.locator(id).click({ delay: 120 });
      await until(async () => (await status()).steps > n, 8000);
      await page.waitForTimeout(600);
    }
  }
  const pris = (await status()).steps;
  const reviewP = ctx.waitForEvent('page', (p) => /review\.html/.test(p.url()));
  await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
  const review = await reviewP;
  await review.setViewportSize({ width: 1440, height: 900 });
  await review.waitForSelector('#send:not([disabled])');
  await review.waitForTimeout(600);

  await refus.pose(ctx);
  await review.click('#send');
  // Message d'erreur de l'écran (bandeau role=alert ; le résumé de l'analyse des captures n'en est pas un)
  const alerte = () =>
    review.evaluate(() =>
      [...document.querySelectorAll('[role=alert]:not(#summary)')]
        .filter((e) => e.getBoundingClientRect().height > 0)
        .map((e) => e.innerText.replace(/\s+/g, ' ').trim())
        .join(' '),
    );
  await until(async () => (await alerte()) !== '', 10000);
  const vu = await alerte();
  ok(refus.dit.test(vu), `${nom} : le message dit la cause — vu : « ${vu} »`);
  ok(/rest(ent)? dans ce navigateur/.test(vu), `${nom} : il dit que les captures restent dans ce navigateur`);
  const bouton = () => review.evaluate(() => document.querySelector('#send').innerText.trim());
  if (refus.reessayer)
    ok(
      (await bouton()) === 'Réessayer',
      `${nom} : réessayer peut marcher, le bouton dit « ${await bouton()} »`,
    );
  else
    ok(
      !/Réessaye/.test(vu) && (await bouton()) !== 'Réessayer',
      `${nom} : ni le message ni le bouton (« ${await bouton()} ») ne disent de réessayer`,
    );
  // EC-01 : session expirée, l'envoi échouerait à coup sûr : inactif, avec la raison, jusqu'au retour
  const envoi = () =>
    review.evaluate(() => {
      const b = document.querySelector('#send');
      const d = b.getAttribute('aria-describedby');
      return { off: b.disabled, raison: !!d && !!document.getElementById(d)?.innerText.trim() };
    });
  if (refus.session)
    ok(
      (await envoi()).off && (await envoi()).raison,
      `${nom} : « Envoyer » est inactif jusqu’au retour de la connexion (raison en aria-describedby)`,
    );
  else if (refus.etape && mode !== 'html')
    // EC-03 : l'étape trop lourde est connue, l'envoi échouerait de nouveau : inactif tant qu'elle est là
    ok(
      (await envoi()).off && (await envoi()).raison,
      `${nom} : « Envoyer » est inactif tant que l’étape trop lourde est là (raison en aria-describedby)`,
    );
  else if (refus.retirer && mode !== 'html')
    // X3-01 : limite d'étapes, un nouvel essai échouerait pareil : inactif tant qu'aucune étape n'est retirée
    ok(
      (await envoi()).off && (await envoi()).raison,
      `${nom} : « Envoyer » est inactif tant qu’aucune étape n’est retirée (raison en aria-describedby)`,
    );
  else
    ok(
      await until(async () => !(await envoi()).off, 5000),
      `${nom} : le bouton d’envoi redevient disponible`,
    );
  if (refus.retirer && mode !== 'html') {
    await review
      .getByRole('button', { name: 'Retirer des étapes' })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    const focus = await review.evaluate(() => ({
      nom: document.activeElement?.getAttribute('aria-label') ?? '',
      liste: !!document.activeElement?.closest('#caps-list'),
    }));
    ok(
      focus.liste && focus.nom === 'Retirer la capture 1',
      `${nom} : « Retirer des étapes » mène à la liste des captures — focus : « ${focus.nom} »`,
    );
    await review.keyboard.press('Enter');
    await review.waitForTimeout(500);
    ok(
      (await alerte()) === '' && !(await envoi()).off,
      `${nom} : une étape retirée, le bandeau disparaît et « Envoyer » redevient disponible`,
    );
  }

  const reco = await review.getByRole('button', { name: 'Se reconnecter' }).isVisible();
  ok(
    reco === !!refus.session,
    `${nom} : « Se reconnecter » ${refus.session ? 'est proposé' : 'n’est pas proposé'}`,
  );

  if (refus.etape && mode !== 'html') {
    ok(refus.etape.test(vu), `${nom} : l’étape trop lourde est nommée — vu : « ${vu} »`);
    await review
      .getByRole('button', { name: 'Aller à l’étape 1' })
      .click({ timeout: 3000 })
      .catch(() => undefined);
    const focus = await review.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');
    ok(
      focus === 'Retirer la capture 1',
      `${nom} : « Aller à l’étape 1 » mène à sa ligne — focus : « ${focus} »`,
    );
    await review.keyboard.press('Enter');
    await review.waitForTimeout(500);
    ok(
      (await alerte()) === '' && !(await envoi()).off,
      `${nom} : l’étape retirée, le bandeau disparaît et « Envoyer » redevient disponible`,
    );
  }
  if (refus.session) {
    // D2 : « Se reconnecter » ouvre la connexion de l'extension dans un onglet ; la session y est reconnue finie
    const loginP = ctx.waitForEvent('page', { predicate: (p) => /popup\.html/.test(p.url()), timeout: 8000 });
    await review.getByRole('button', { name: 'Se reconnecter' }).click();
    const login = await loginP.catch(() => null);
    const form =
      !!login &&
      !!(await login
        .waitForSelector('#login:not([hidden])', { state: 'visible', timeout: 8000 })
        .catch(() => null));
    ok(form, `${nom} : « Se reconnecter » ouvre la connexion de l’extension dans un onglet`);
    await ctx.unrouteAll({ behavior: 'wait' });
    if (form) {
      await login
        .locator('#login-other:visible')
        .click({ timeout: 3000 })
        .catch(() => undefined);
      await login.fill('#email', 'a@b.c');
      await login.fill('#password', 'x');
      await login.click('button[form=login]');
    }
    await review.bringToFront();
    const retour = await until(
      () => review.evaluate(() => /Vous êtes reconnecté\./.test(document.body.innerText)),
      8000,
    );
    ok(
      retour && (await alerte()) === '' && (await bouton()) === 'Reprendre l’envoi' && !(await envoi()).off,
      `${nom} : au retour, « Vous êtes reconnecté. », plus d’erreur, bouton « ${await bouton()} » actif`,
    );
  }
  // La cause levée (session retrouvée, droits rendus, place faite) : le même bouton envoie tout
  await ctx.unrouteAll({ behavior: 'wait' });
  await review.click('#send');
  const parti = await until(async () => /\/demos\/[^/]+\/edit/.test(review.url()), 20000);
  ok(parti, `${nom} : la cause levée, le même bouton envoie les ${pris} étapes, sans rien refaire`);
  await ctx.close();
}

site.listen(0, async () => {
  SITE = `http://localhost:${site.address().port}`;
  const seul = process.env.REFUS;
  try {
    for (const mode of ['clicks', 'html'])
      for (const refus of REFUS) if (!seul || refus.nom.includes(seul)) await jouer(mode, refus);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  }
  site.close();
});
