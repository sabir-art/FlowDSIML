/**
 * Navigateur fermé avant l'envoi (défaut 2 de docs/tech/capture-en-direct.md, priorité du chef du 24/12).
 * Les captures restaient dans le navigateur, mais rien ne proposait de les reprendre, et la capture suivante
 * les effaçait sans prévenir. Le test ferme vraiment le navigateur puis le rouvre sur le même profil.
 *  1. Capture terminée, vérification ouverte, navigateur fermé : au retour, le popup montre « Une capture
 *     n'a pas été envoyée », avec « Vérifier et envoyer » et « Supprimer » ; les modes attendent ce choix
 *     (textes et présentation : docs/ux/specs/capture-en-direct.md §5).
 *  2. Démarrer une autre capture sans choisir est refusé : rien n'est effacé.
 *  3. « Vérifier et envoyer » rouvre la vérification avec les captures et leur destination.
 *  4. Capture jamais terminée (navigateur fermé pendant la capture) : ses étapes sont reprises aussi.
 *  4 bis. Envoi coupé en cours : « L'envoi s'est arrêté à 1 sur 3 », « Reprendre l'envoi ».
 *  5. « Supprimer » demande une confirmation, puis efface ; les modes reviennent.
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
  // Échec isolé du 25/12 (accueil pas affiché en 30 s, jamais reproduit en 8 passages sous charge ni en 40
  // connexions) : si l'attente échoue encore, le test dit ce que le popup affiche, puis échoue comme avant
  await popup.waitForSelector('#setup:not([hidden])').catch(async (e) => {
    const vu = await popup
      .evaluate(() => ({
        sections: [...document.querySelectorAll('section, #error, #connect-wait')]
          .filter((x) => !x.hidden && x.getBoundingClientRect().height > 0)
          .map((x) => x.id),
        erreur: document.querySelector('#error-text')?.textContent.trim() ?? '',
        texte: document.body.innerText.replace(/\s+/g, ' ').slice(0, 300),
      }))
      .catch((x) => ({ illisible: String(x) }));
    console.log(`# accueil du popup pas affiché : ${JSON.stringify(vu)}`);
    throw e;
  });
  const tabId = await popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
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
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-'));

  // 1. Capture terminée, vérification ouverte, puis le navigateur est fermé
  let s = await ouvrir(profil);
  await capturer(s, ['#a', '#b'], true);
  ok((await gardees(s.popup)) === 2, 'deux captures gardées, vérification ouverte');
  await s.ctx.close();

  s = await ouvrir(profil);
  await s.popup.waitForSelector('#setup:not([hidden])', { timeout: 20000 });
  await s.popup.waitForSelector('#unsent:not([hidden])', { timeout: 10000 }).catch(() => undefined);
  let c = await carte(s.popup);
  ok(
    c.carte &&
      /^Une capture n’a pas été envoyée 2 étapes · Catalogue Commencée le (1er|\d{1,2}) (janv\.|févr\.|mars|avr\.|mai|juin|juil\.|août|sept\.|oct\.|nov\.|déc\.) à \d\d:\d\d · espace Acme Elle est toujours dans ce navigateur\. Choisissez avant d’en commencer une autre\. Vérifier et envoyer Supprimer$/.test(
        c.texte,
      ),
    `navigateur rouvert : le popup dit ce qui est gardé et propose « Vérifier et envoyer » ou « Supprimer » (${c.texte})`,
  );
  ok(
    c.focus === 'unsent-resume' && c.nomme === 'unsent-t' && c.icone,
    `carte d’information : icône cloud-off, focus sur le bouton principal, nommée par son titre (${JSON.stringify({ focus: c.focus, nomme: c.nomme, icone: c.icone })})`,
  );
  ok(c.carte && !c.modes, 'les modes attendent ce choix');

  // 2. Démarrer une autre capture sans choisir : refusé, rien n'est effacé
  const autre = await s.ctx.newPage();
  await autre.goto(`${SITE}/catalogue`);
  const tabId = await s.popup.evaluate(async (u) => (await chrome.tabs.query({ url: `${u}/*` }))[0].id, SITE);
  const refus = await s.popup.evaluate(
    (a) =>
      chrome.runtime.sendMessage({ type: 'fd:start', workspaceId: a.WS, title: 'Autre', tabId: a.tabId }),
    { WS, tabId },
  );
  ok(
    !refus?.recording && (await gardees(s.popup)) === 2,
    `une autre capture ne démarre pas et n’efface rien (${await gardees(s.popup)} captures gardées, en cours : ${!!refus?.recording})`,
  );
  ok(
    /n’a pas été envoyée/.test(refus?.lastError ?? ''),
    `le refus est dit en mots simples (${refus?.lastError})`,
  );
  await autre.close();

  // 3. « Reprendre l'envoi »
  const reviewP = s.ctx.waitForEvent('page', (p) => p.url().includes('/review.html'), { timeout: 15000 });
  await s.popup.reload();
  await s.popup.waitForSelector('#unsent:not([hidden])');
  await s.popup.click('#unsent-resume').catch(() => undefined);
  const review = await reviewP.catch(() => null);
  const repris = review
    ? await review
        .waitForSelector('#rail .rv-thumb')
        .then(() =>
          review.evaluate(() => ({
            vignettes: document.querySelectorAll('#rail .rv-thumb').length,
            destination: document.getElementById('subtitle').textContent.trim(),
            bouton: !document.getElementById('send').disabled,
          })),
        )
        .catch(() => null)
    : null;
  ok(
    !!repris && repris.vignettes === 2 && /Catalogue/.test(repris.destination) && repris.bouton,
    `« Vérifier et envoyer » rouvre la vérification avec les captures et leur destination (${JSON.stringify(repris)})`,
  );
  await s.ctx.close();

  // 4. Capture jamais terminée : navigateur fermé pendant la capture
  const profil2 = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-ext-'));
  s = await ouvrir(profil2);
  await capturer(s, ['#a', '#b', '#a'], false);
  await s.ctx.close();
  s = await ouvrir(profil2);
  await s.popup.waitForSelector('#setup:not([hidden])', { timeout: 20000 });
  await s.popup.waitForSelector('#unsent:not([hidden])', { timeout: 10000 }).catch(() => undefined);
  c = await carte(s.popup);
  ok(
    c.carte && /3 étapes · Catalogue Commencée le /.test(c.texte),
    `capture jamais terminée : ses étapes et leur destination sont retrouvées (${c.texte})`,
  );
  const review2P = s.ctx.waitForEvent('page', (p) => p.url().includes('/review.html'), { timeout: 15000 });
  const p2 = await s.ctx.newPage();
  await p2.goto(`chrome-extension://${s.extId}/popup.html`);
  await p2.waitForSelector('#unsent:not([hidden])').catch(() => undefined);
  await p2.click('#unsent-resume').catch(() => undefined);
  const review2 = await review2P.catch(() => null);
  const n2 = review2
    ? await review2
        .waitForSelector('#rail .rv-thumb')
        .then(() => review2.locator('#rail .rv-thumb').count())
        .catch(() => 0)
    : 0;
  ok(n2 === 3, `sa vérification s’ouvre avec ses 3 captures (${n2})`);

  // 4 bis. Envoi coupé en cours (plan d'envoi gardé : 1 étape déjà dans la démo) : la carte le dit
  const p3 = await s.ctx.newPage();
  await p3.goto(`chrome-extension://${s.extId}/popup.html`);
  await p3.waitForSelector('#unsent:not([hidden])').catch(() => undefined);
  await p3.evaluate(
    () =>
      new Promise((res) => {
        const r = indexedDB.open('fd-pending', 1);
        r.onsuccess = () => {
          const g = r.result.transaction('captures').objectStore('captures').getAllKeys();
          g.onsuccess = () =>
            chrome.storage.local
              .set({
                'fd.sendPlan': {
                  captures: g.result,
                  demoId: '22222222-2222-4222-8222-222222222222',
                  newDemo: false,
                  base: 0,
                  slots: {},
                  hotspots: {},
                  done: [g.result[0]],
                },
              })
              .then(res);
        };
      }),
  );
  await p3.reload();
  await p3.waitForSelector('#unsent:not([hidden])').catch(() => undefined);
  c = await carte(p3);
  ok(
    /^L’envoi s’est arrêté à 1 sur 3 Catalogue · espace Acme La première étape est déjà dans la démo\. Le reste est toujours dans ce navigateur\. Choisissez avant d’en commencer une autre\. Reprendre l’envoi Supprimer$/.test(
      c.texte,
    ),
    `envoi coupé en cours : la carte dit où il s’est arrêté et propose « Reprendre l’envoi » (${c.texte})`,
  );

  // 5. « Supprimer » : confirmation, puis effacement
  await p3.click('#unsent-delete').catch(() => undefined);
  const question = await p3.evaluate(() => ({
    texte: document.getElementById('unsent-ask').innerText.replace(/\s+/g, ' ').trim(),
    vue: document.getElementById('unsent-ask').getBoundingClientRect().height > 0,
    focus: document.activeElement?.id,
    rouge: document.getElementById('unsent-yes').classList.contains('btn-danger'),
  }));
  ok(
    question.vue &&
      /^Supprimer cette capture.\? Les 2 étapes non envoyées seront perdues\. Celle déjà dans la démo reste\. Supprimer la capture Annuler$/.test(
        question.texte,
      ) &&
      question.focus === 'unsent-keep' &&
      question.rouge,
    `« Supprimer » demande une confirmation qui dit ce qui est perdu et ce qui reste, focus sur « Annuler » (${JSON.stringify(question)})`,
  );
  ok((await gardees(p3)) === 3, 'rien n’est effacé avant la confirmation');
  await p3.click('#unsent-yes').catch(() => undefined);
  await p3.waitForSelector('#unsent', { state: 'hidden' }).catch(() => undefined);
  await p3.waitForTimeout(500);
  c = await carte(p3);
  ok(
    (await gardees(p3)) === 0 && !c.carte && c.modes,
    `après confirmation : captures effacées, les modes reviennent (${JSON.stringify(c)})`,
  );
  ok(
    s.ctx.pages().every((p) => !p.url().includes('/review.html')),
    'l’onglet de vérification est fermé',
  );
  await s.ctx.close();
  site.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
