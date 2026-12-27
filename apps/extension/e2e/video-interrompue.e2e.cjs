/**
 * Passage « tout va mal », vidéo : l'enregistrement est interrompu (navigateur fermé, extension mise à jour)
 * avant « Terminer ». La vidéo n'était gardée qu'en mémoire jusqu'à la fin : tout était perdu, sans un mot.
 * Le test enregistre le faux flux des tests, ferme vraiment le navigateur en plein enregistrement, puis le
 * rouvre sur le même profil.
 *  1. Au retour, le popup propose la capture : « Une capture n'a pas été envoyée », « Vidéo · … ».
 *  2. « Vérifier et envoyer » ouvre la vérification de la vidéo : ce qui a été enregistré est là et se lit.
 *  3. Les morceaux gardés au fil de l'eau sont effacés une fois la vidéo retrouvée (rien en double).
 *  4. « Supprimer la capture » efface tout : plus rien dans le navigateur.
 *  5. Reprise impossible (morceaux perdus) : le popup le dit, jamais de silence ; rien ne reste ensuite.
 *  6. « Terminer » : la vidéo est rangée comme avant, les morceaux gardés au fil de l'eau sont effacés.
 *  7. Abandon : rien n'est gardé.
 * La donnée personnelle repérée pendant l'enregistrement est retrouvée avec la vidéo (elle sera masquée).
 * Rien ne quitte le navigateur avant l'envoi : aucune requête de dépôt pendant tout le test.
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
const MOCK = 'http://localhost:54400';
let SITE = '';
const site = require('http').createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(
    '<html lang="fr"><head><meta charset="utf-8"><title>Catalogue</title></head>' +
      '<body style="font-family:sans-serif;padding:24px"><h1>Catalogue</h1>' +
      '<p>Trois produits en stock. Contact : camille@exemple.example</p>' +
      '<p><button id="a" style="font-size:18px;padding:10px">Trier</button></p></body></html>',
  );
});
const until = async (fn, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
};
const ext = path.resolve(__dirname, '../.output/chrome-mv3');
/** `ecran` : page de l'extension ouverte en premier (le popup cherche une capture gardée dès qu'il s'ouvre). */
const ouvrir = async (profil, ecran = 'popup.html') => {
  const ctx = await chromium.launchPersistentContext(profil, {
    headless: true,
    locale: 'fr-FR',
    channel: 'chromium',
    viewport: { width: 1280, height: 720 },
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const popup = await ctx.newPage();
  const base = `chrome-extension://${sw.url().split('/')[2]}`;
  await popup.goto(`${base}/${ecran}`);
  return { ctx, popup, base };
};
/** Ce que le navigateur garde d'une vidéo : la vidéo prête à vérifier, et les morceaux au fil de l'eau. */
const garde = (popup) =>
  popup.evaluate(async () => {
    const lire = (base, magasin) =>
      new Promise((res) => {
        const req = indexedDB.open(base);
        req.onerror = () => res([]);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(magasin)) return (db.close(), res([]));
          const all = db.transaction(magasin).objectStore(magasin).getAll();
          all.onsuccess = () => (db.close(), res(all.result));
          all.onerror = () => (db.close(), res([]));
        };
      });
    const [video] = await lire('fd-video', 'video');
    const morceaux = await lire('fd-video-draft', 'chunks');
    return {
      video: video
        ? {
            octets: video.blob.size,
            dureeMs: video.durationMs,
            titre: video.title,
            aFlouter: (video.masks ?? []).filter((m) => m.frames.length).length,
          }
        : null,
      morceaux: morceaux.length,
    };
  });
/** Démarre une vidéo sur le faux flux et l'enregistre `ms` millisecondes. */
async function enregistrer(s, ms) {
  const page = await s.ctx.newPage();
  await page.goto(`${SITE}/catalogue`);
  // Le popup choisit son écran après une lecture asynchrone de la session : on attend qu'il en montre un
  // (connexion ou accueil) avant de regarder lequel, sinon une lecture trop tôt saute la connexion
  await s.popup.waitForSelector('#login:not([hidden]), #setup:not([hidden])');
  if (await s.popup.locator('#login:not([hidden])').isVisible()) {
    await s.popup
      .locator('#login-other:visible')
      .click({ timeout: 3000 })
      .catch(() => undefined);
    await s.popup.fill('#email', 'a@b.c');
    await s.popup.fill('#password', 'x');
    await s.popup.click('button[form=login]');
  }
  await s.popup.waitForSelector('#setup:not([hidden])');
  const tabId = await s.popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  await s.popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({
        type: 'fd:start',
        workspaceId: a.WS,
        title: 'Visite du catalogue',
        tabId: a.tabId,
        mode: 'video',
        streamId: 'fd-e2e-faux-flux',
      }),
    { WS, tabId },
  );
  await page.bringToFront();
  const status = () => s.popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:status' }));
  const parti = await until(async () => (await status()).recording === true, 15000);
  // Le décompte passé, l'enregistrement tourne : on le laisse produire des morceaux
  await page.waitForTimeout(4000 + ms);
  return parti;
}

site.listen(0, async () => {
  SITE = `http://localhost:${site.address().port}`;
  const depuis = (await (await fetch(`${MOCK}/__log`)).json()).length;
  try {
    // ----- Navigateur fermé en plein enregistrement -----
    const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-'));
    let s = await ouvrir(profil);
    ok(await enregistrer(s, 6000), 'la vidéo s’enregistre (faux flux des tests)');
    await s.ctx.close();

    s = await ouvrir(profil);
    await s.popup.waitForTimeout(1500);
    const accueil = () => s.popup.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
    const propose = await until(async () => /Une capture n’a pas été envoyée/.test(await accueil()), 8000);
    ok(
      propose && /Vidéo · Visite du catalogue/.test(await accueil()),
      `1. au retour, le popup propose la vidéo interrompue — vu : « ${(await accueil()).slice(0, 200)} »`,
    );
    const g1 = await garde(s.popup);
    ok(
      !!g1.video && g1.video.octets > 20000 && g1.video.dureeMs >= 3000,
      `2. ce qui a été enregistré est gardé (${g1.video ? `${g1.video.octets} octets, ${g1.video.dureeMs} ms` : 'rien'})`,
    );
    ok(
      (g1.video?.aFlouter ?? 0) >= 1,
      `2. la donnée personnelle repérée pendant l’enregistrement est retrouvée avec lui (${g1.video?.aFlouter ?? 0} à flouter)`,
    );
    ok(
      g1.morceaux === 0,
      `3. les morceaux gardés au fil de l’eau sont effacés une fois la vidéo retrouvée (${g1.morceaux})`,
    );
    const revueP = s.ctx.waitForEvent('page', {
      predicate: (p) => /video-review\.html/.test(p.url()),
      timeout: 8000,
    });
    revueP.catch(() => undefined);
    await s.popup
      .getByRole('button', { name: 'Vérifier et envoyer' })
      .click()
      .catch(() => undefined);
    const revue = await revueP.then(
      (p) => p,
      () => null,
    );
    const lue =
      !!revue &&
      (await until(
        () =>
          revue.evaluate(() => {
            const v = document.querySelector('video');
            return !!v && v.readyState >= 2 && v.videoWidth > 0;
          }),
        15000,
      ));
    ok(lue, '2. « Vérifier et envoyer » ouvre la vérification, et la vidéo se lit');
    if (revue) await revue.close();
    // Le popup s'est fermé en ouvrant la vérification : on le rouvre
    s.popup = await s.ctx.newPage();
    await s.popup.goto(`${s.base}/popup.html`);
    await s.popup.waitForTimeout(1200);
    await s.popup
      .getByRole('button', { name: 'Supprimer', exact: true })
      .click()
      .catch(() => undefined);
    await s.popup
      .getByRole('button', { name: 'Supprimer la capture' })
      .click()
      .catch(() => undefined);
    await s.popup.waitForTimeout(800);
    const g2 = await garde(s.popup);
    ok(propose && !g2.video && g2.morceaux === 0, '4. « Supprimer la capture » efface tout du navigateur');
    await s.ctx.close();

    // ----- « Terminer » et abandon : rien ne reste des morceaux gardés au fil de l'eau -----
    s = await ouvrir(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')));
    await enregistrer(s, 2500);
    const pendant = await garde(s.popup);
    ok(
      pendant.morceaux >= 2 && !pendant.video,
      `6. pendant l’enregistrement, les morceaux sont gardés (${pendant.morceaux})`,
    );
    await s.popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:stop' }));
    const fini = await until(async () => !!(await garde(s.popup)).video, 15000);
    await s.popup.waitForTimeout(1000);
    const apres = await garde(s.popup);
    ok(
      fini && apres.morceaux === 0,
      `6. après « Terminer », la vidéo est rangée et les morceaux effacés (${apres.morceaux} ; ${apres.video?.aFlouter} à flouter)`,
    );
    await s.ctx.close();
    s = await ouvrir(fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-')));
    await enregistrer(s, 2500);
    await s.popup.evaluate(() => chrome.runtime.sendMessage({ type: 'fd:cancel' }));
    await s.popup.waitForTimeout(2500);
    const abandon = await garde(s.popup);
    ok(
      !abandon.video && abandon.morceaux === 0,
      `7. après l’abandon, rien n’est gardé (${abandon.morceaux} morceau)`,
    );
    await s.ctx.close();

    // ----- Reprise impossible : les morceaux gardés sont illisibles -----
    const profil2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-'));
    s = await ouvrir(profil2);
    await enregistrer(s, 3000);
    await s.ctx.close();
    // Une autre page de l'extension d'abord : les morceaux sont effacés avant que le popup ne regarde
    s = await ouvrir(profil2, 'permissions.html');
    await s.popup.evaluate(
      () =>
        new Promise((res, rej) => {
          const req = indexedDB.open('fd-video-draft');
          req.onerror = () => rej(req.error);
          req.onsuccess = () => {
            const t = req.result.transaction('chunks', 'readwrite');
            t.objectStore('chunks').clear();
            t.oncomplete = () => (req.result.close(), res(true));
            t.onerror = () => rej(t.error);
          };
        }),
    );
    await s.popup.goto(`${s.base}/popup.html`);
    const dit = await until(
      async () =>
        /enregistrement vidéo a été interrompu.*n’a pas pu être récupéré/.test(
          await s.popup.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')),
        ),
      8000,
    );
    const vu5 = await s.popup.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 220));
    ok(dit, `5. reprise impossible : le popup le dit — vu : « ${vu5} »`);
    const g3 = await garde(s.popup);
    ok(!g3.video && g3.morceaux === 0, '5. rien ne reste ensuite dans le navigateur');
    await s.ctx.close();
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
    // Un navigateur resté ouvert retiendrait le test
    setTimeout(() => process.exit(1), 2000);
  }
  const depots = (await (await fetch(`${MOCK}/__log`)).json())
    .slice(depuis)
    .filter((r) => r.m !== 'GET' && /storage\/v1|functions\/v1\/media|rest\/v1\/(demos|steps)/.test(r.u));
  ok(depots.length === 0, `rien n’a quitté le navigateur pendant le test (${depots.length} dépôt)`);
  site.close();
});
